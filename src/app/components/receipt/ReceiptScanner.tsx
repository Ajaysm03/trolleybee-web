import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  Upload, Camera, X, Check, Loader2, Plus, RotateCcw, AlertTriangle,
  Sparkles, CheckCheck, Square, ShoppingBag, AlertCircle,
  TrendingUp, BarChart3, Receipt, Download, RefreshCw, Search,
  ArrowRight, ScanLine, ClipboardCheck, ChartNoAxesCombined,
  Wallet, Layers,
} from 'lucide-react';
import { useData } from '../../lib/DataContext';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { parseGroceryInput } from '../../lib/unitDetection';
import { getLocalizedItemName } from '../../lib/i18n';
import { apiFetch, ApiError } from '../../lib/api';
import { useCurrency } from '../../lib/currencyContext';
import { formatCurrency } from '../../lib/formatCurrency';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { ReceiptStats } from './ReceiptStats';
import { ReceiptHistorySection } from './ReceiptHistorySection';
import { PriceComparison } from './PriceComparison';
import { GlassTile, artForItem } from '../glass/GlassArt';
import { ZoomableImageViewer } from './ZoomableImageViewer';

interface ScannedItem {
  name: string;
  local_name?: string | null;
  quantity: number;
  unit: string;
  price: number;
  selected: boolean;
  isDuplicate?: boolean;
  lowConfidence?: boolean;
}

interface MatchedListItem {
  listId: string;
  listName: string;
  itemId: string;
  itemName: string;
  confidence: number;
}

interface ReceiptHistoryRecord {
  id: string;
  store_name: string;
  receipt_date: string;
  items: Array<{ name: string; quantity: number; unit: string; price: number }>;
  total: number;
  item_count: number;
  list_name: string | null;
  user_name: string;
  created_at: string;
}

type ScanPhase = 'idle' | 'review_images' | 'resizing' | 'uploading' | 'processing' | 'done' | 'error' | 'not_receipt';

/**
 * Where the items on the review screen came from:
 *  - 'scan':  a freshly scanned receipt → added as PURCHASED on the receipt date
 *             and saved to receipt history (counts as spend).
 *  - 'readd': copied from an old receipt in history → added as NOT purchased
 *             (a shopping reminder); no new receipt, no spend.
 */
type ReviewSource = 'scan' | 'readd';

/** The server accepts at most 8 pages per receipt. */
const MAX_PAGES = 8;
/** Keep the whole scan request comfortably under the server's ~4 MB limit. */
const MAX_TOTAL_IMAGE_CHARS = 3.4 * 1024 * 1024;

/** Today's date (or the given date) as YYYY-MM-DD in the user's LOCAL time zone. */
function localDateString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Re-encode a data URL as a JPEG no larger than maxSide px on its longest side. */
function reencodeImage(dataUrl: string, maxSide: number, quality: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      const ratio = Math.min(1, maxSide / Math.max(width, height));
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve(dataUrl); return; }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Shrink the pages until all of them together fit in MAX_TOTAL_IMAGE_CHARS.
 * Each page gets an equal share; oversized pages are re-encoded at lower
 * quality / resolution step by step.
 */
async function fitImagesToBudget(imgs: string[]): Promise<string[]> {
  const total = imgs.reduce((sum, img) => sum + img.length, 0);
  if (total <= MAX_TOTAL_IMAGE_CHARS) return imgs;
  const perImage = MAX_TOTAL_IMAGE_CHARS / imgs.length;
  const steps: Array<[number, number]> = [
    [1600, 0.75], [1400, 0.7], [1200, 0.65], [1000, 0.6], [900, 0.55], [800, 0.5],
  ];
  return Promise.all(imgs.map(async (img) => {
    if (img.length <= perImage) return img;
    let best = img;
    for (const [side, quality] of steps) {
      best = await reencodeImage(img, side, quality);
      if (best.length <= perImage) break;
    }
    return best;
  }));
}

/** Turn a scan failure into a short, friendly sentence. */
function scanErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 413) return 'These photos are too large to send. Try fewer pages or retake them a bit further away.';
    if (err.status === 429) return "Your family has used today's AI allowance. Please try again tomorrow.";
  }
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong while scanning. Please try again.';
}

export function ReceiptScanner() {
  const { addItems, lists, items, loadItems } = useData();
  const { user } = useAuth();
  const { language } = useLanguage();
  const { currency, currencySymbol } = useCurrency();
  const [images, setImages] = useState<string[]>([]);
  // Page shown in the full-screen zoomable photo viewer (null = closed).
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const closeViewer = useCallback(() => setViewerIndex(null), []);
  const [reviewSource, setReviewSource] = useState<ReviewSource>('scan');
  const [scanPhase, setScanPhase] = useState<ScanPhase>('idle');
  const [scannedItems, setScannedItems] = useState<ScannedItem[]>([]);
  const [storeName, setStoreName] = useState('');
  const [receiptDate, setReceiptDate] = useState('');
  const [receiptTotal, setReceiptTotal] = useState<number | null>(null);
  const [receiptSubtotal, setReceiptSubtotal] = useState<number | null>(null);
  const [receiptTax, setReceiptTax] = useState<number | null>(null);
  const [monthlyBudget, setMonthlyBudget] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [matchedItems, setMatchedItems] = useState<MatchedListItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  // Timer that switches the spinner text from "uploading" to "processing"
  const processingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const clearProcessingTimer = useCallback(() => {
    if (processingTimerRef.current) {
      clearTimeout(processingTimerRef.current);
      processingTimerRef.current = null;
    }
  }, []);

  // Stop timers when leaving the page
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearProcessingTimer();
    };
  }, [clearProcessingTimer]);

  // Receipt history
  const [receiptHistory, setReceiptHistory] = useState<ReceiptHistoryRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const activeLists = lists.filter(l => !l.is_archived);
  const [selectedListId, setSelectedListId] = useState<string>(activeLists[0]?.id || '');

  const hasHistory = receiptHistory.length > 0;

  React.useEffect(() => {
    if (!selectedListId && activeLists.length > 0) {
      setSelectedListId(activeLists[0].id);
    }
  }, [activeLists, selectedListId]);

  // Load items for selected list (for duplicate detection)
  useEffect(() => {
    if (selectedListId) {
      loadItems(selectedListId);
    }
  }, [selectedListId, loadItems]);

  // Duplicate detection: check scanned items against existing list items
  const existingItemNames = useMemo(() => {
    const listItems = items[selectedListId] || [];
    return new Set(listItems.map(i => (i.canonical_name || i.display_name || '').toLowerCase().trim()));
  }, [items, selectedListId]);

  // Update duplicate flags when scanned items or selected list changes
  useEffect(() => {
    if (scanPhase !== 'done' || scannedItems.length === 0) return;
    setScannedItems(prev =>
      prev.map(item => ({
        ...item,
        isDuplicate: existingItemNames.has(item.name.toLowerCase().trim()),
      }))
    );
  }, [existingItemNames, scanPhase]);

  const duplicateCount = scannedItems.filter(i => i.isDuplicate && i.selected).length;

  // Load receipt history
  const loadReceiptHistory = useCallback(async () => {
    if (!user?.family_group_id) {
      console.log('Receipt history: No family_group_id, skipping load');
      return;
    }
    setLoadingHistory(true);
    try {
      console.log(`Loading receipt history for family: ${user.family_group_id}`);
      const data = await apiFetch(`/receipt/history/${user.family_group_id}`);
      console.log('Receipt history response:', Array.isArray(data) ? `${data.length} receipts` : typeof data, data);
      
      // Normalize data — ensure all receipts have required fields with safe defaults
      const normalized = (Array.isArray(data) ? data : []).map((r: any) => ({
        ...r,
        id: r.id || '',
        store_name: r.store_name || 'Unknown Store',
        receipt_date: r.receipt_date || r.created_at?.split('T')[0] || '',
        items: Array.isArray(r.items) ? r.items.map((item: any) => ({
          name: item.name || 'Unknown',
          quantity: Number(item.quantity) || 1,
          unit: item.unit || 'pieces',
          price: Number(item.price) || 0,
        })) : [],
        total: Number(r.total) || 0,
        item_count: r.item_count || (Array.isArray(r.items) ? r.items.length : 0),
        list_name: r.list_name || null,
        user_name: r.user_name || 'Unknown',
        created_at: r.created_at || '',
      }));
      
      setReceiptHistory(normalized);
    } catch (err) {
      console.error('Load receipt history error:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [user?.family_group_id]);

  useEffect(() => {
    loadReceiptHistory();
  }, [loadReceiptHistory]);

  // Load family monthly budget goal (for the budget-impact preview)
  useEffect(() => {
    if (!user?.family_group_id) return;
    apiFetch(`/family/${user.family_group_id}/monthly-budget`)
      .then(data => setMonthlyBudget(typeof data?.amount === 'number' ? data.amount : null))
      .catch(() => {});
  }, [user?.family_group_id]);

  // Accurate 2-decimal money formatting in the family's currency
  const fmtMoney = useCallback((n: number) => formatCurrency(n, currency), [currency]);

  // Resize image to reduce payload size before sending to server
  const resizeImage = useCallback((dataUrl: string, maxWidth = 1600, maxHeight = 2400): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d')!;
        ctx.filter = 'contrast(1.1) brightness(1.05)';
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }, []);

  // Scan ALL collected pages as one receipt
  const performScanAll = useCallback(async (imgs: string[]) => {
    if (imgs.length === 0) return;
    if (!user?.family_group_id) {
      setErrorMessage('Join or create a family first to scan receipts.');
      setScanPhase('error');
      return;
    }
    setReviewSource('scan');
    setScanPhase('resizing');
    setErrorMessage('');
    clearProcessingTimer();
    try {
      // Make sure the request stays under the server's size limit
      const pages = await fitImagesToBudget(imgs.slice(0, MAX_PAGES));
      if (!mountedRef.current) return;
      setScanPhase('uploading');
      const fetchPromise = apiFetch('/receipt/scan', {
        method: 'POST',
        body: JSON.stringify({ images: pages, language, familyGroupId: user.family_group_id }),
      });
      processingTimerRef.current = setTimeout(() => {
        processingTimerRef.current = null;
        if (mountedRef.current) setScanPhase('processing');
      }, 1500);
      const result = await fetchPromise;
      clearProcessingTimer();
      if (!mountedRef.current) return;

      if (result.error === 'not_a_receipt') { setScanPhase('not_receipt'); return; }
      if (result.error) throw new Error(result.error);
      if (!result.items || result.items.length === 0) { setScanPhase('not_receipt'); return; }

      const parsedItems: ScannedItem[] = result.items.map((item: any) => ({
        name: String(item?.name ?? ''),
        local_name: item?.local_name ?? null,
        quantity: Number(item?.quantity) || 1,
        unit: item?.unit || 'pieces',
        // price is the LINE TOTAL for the whole quantity, as printed on the receipt
        price: Number(item?.price) || 0,
        selected: true,
        isDuplicate: existingItemNames.has(String(item?.name ?? '').toLowerCase().trim()),
        lowConfidence: Boolean(item?.low_confidence),
      }));

      setScannedItems(parsedItems);
      setStoreName(result.store_name || '');
      setReceiptDate(result.date || localDateString());
      setReceiptTotal(result.total ?? null);
      setReceiptSubtotal(result.subtotal ?? null);
      setReceiptTax(result.tax ?? null);
      setMatchedItems(Array.isArray(result.matched_list_items) ? result.matched_list_items : []);
      setScanPhase('done');

      const dupCount = parsedItems.filter(i => i.isDuplicate).length;
      if (dupCount > 0) {
        toast.warning(t('receipt.duplicatesFound', language).replace('{count}', String(dupCount)));
      } else {
        toast.success(t('receipt.itemsFound', language).replace('{count}', String(parsedItems.length)));
      }
    } catch (err: unknown) {
      console.error('Receipt scan error:', err);
      if (!mountedRef.current) return;
      setErrorMessage(scanErrorMessage(err));
      setScanPhase('error');
    } finally {
      // Never leave the "processing" timer running (it would bring the spinner back)
      clearProcessingTimer();
    }
  }, [language, existingItemNames, user?.family_group_id, clearProcessingTimer]);

  // Collect one or more selected files: resize each, append to the page list,
  // and move to the review state so the user can add more or scan.
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const valid = files.filter(f => {
      if (!f.type.startsWith('image/')) { toast.error('Please select image files only'); return false; }
      if (f.size > 20 * 1024 * 1024) { toast.error(`"${f.name}" is too large (max 20MB)`); return false; }
      return true;
    });
    if (valid.length === 0) return;

    // Only up to MAX_PAGES pages per receipt
    const remaining = MAX_PAGES - images.length;
    if (remaining <= 0) {
      toast.error(`A receipt can have at most ${MAX_PAGES} pages`);
      return;
    }
    const accepted = valid.slice(0, remaining);
    if (accepted.length < valid.length) {
      toast.warning(`Only ${MAX_PAGES} pages per receipt — extra photos were skipped`);
    }

    setScanPhase('review_images');
    const readAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = ev => resolve(ev.target?.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    try {
      const resizedList = await Promise.all(
        accepted.map(async f => resizeImage(await readAsDataUrl(f))),
      );
      setImages(prev => [...prev, ...resizedList].slice(0, MAX_PAGES));
    } catch {
      toast.error('Failed to read one or more images');
    }
  };

  const removeImage = (index: number) => {
    setImages(prev => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length === 0) setScanPhase('idle');
      return next;
    });
  };

  const toggleItem = (index: number) => {
    setScannedItems(prev => prev.map((item, i) => i === index ? { ...item, selected: !item.selected } : item));
  };
  const toggleAll = () => {
    const allSelected = scannedItems.every(i => i.selected);
    setScannedItems(prev => prev.map(item => ({ ...item, selected: !allSelected })));
  };
  const updateScannedItem = (index: number, field: keyof ScannedItem, value: any) => {
    setScannedItems(prev => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };
  const addManualItem = () => {
    setScannedItems(prev => [...prev, { name: '', quantity: 1, unit: 'pieces', price: 0, selected: true }]);
  };
  const removeItem = (index: number) => {
    setScannedItems(prev => prev.filter((_, i) => i !== index));
  };
  const handleReset = () => {
    clearProcessingTimer();
    setImages([]); setScannedItems([]); setStoreName(''); setReceiptDate('');
    setReceiptTotal(null); setReceiptSubtotal(null); setReceiptTax(null);
    setScanPhase('idle'); setErrorMessage(''); setMatchedItems([]);
    setReviewSource('scan');
  };

  // Try the same pages again after an error
  const handleRetry = () => {
    if (images.length > 0) performScanAll(images);
    else handleReset();
  };

  const atPageLimit = images.length >= MAX_PAGES;

  const handleAddItems = async () => {
    if (!selectedListId) { toast.error('Please select a list'); return; }
    const selectedItems = scannedItems.filter(i => i.selected && i.name.trim());
    if (selectedItems.length === 0) { toast.error('No items selected'); return; }
    const isReAdd = reviewSource === 'readd';
    setAdding(true);
    try {
      // Receipt date is a local calendar day; noon local time avoids any day shift.
      const purchasedAt = receiptDate ? new Date(receiptDate + 'T12:00:00').toISOString() : new Date().toISOString();
      const itemsToAdd = selectedItems.map(item => {
        const parsed = parseGroceryInput(item.name);
        const p = parsed[0];
        const base = {
          canonical_name: p?.canonical_name || item.name.toLowerCase(),
          display_name: getLocalizedItemName(p?.canonical_name || item.name.toLowerCase(), language) || item.name,
          quantity: item.quantity, unit: item.unit, category: p?.category || 'other',
          // price = line total for the whole quantity (never multiplied by quantity)
          price: item.price,
        };
        if (isReAdd) {
          // Re-adding from history = a shopping reminder: NOT purchased, no spend.
          return { ...base, is_purchased: false };
        }
        return {
          ...base,
          is_purchased: true, purchased_by: user?.id,
          purchased_by_name: user?.name, purchased_at: purchasedAt,
        };
      });
      // DataContext shows its own error toast and rejects on failure.
      await addItems(selectedListId, itemsToAdd);

      if (!isReAdd) {
        const selectedList = lists.find(l => l.id === selectedListId);
        try {
          await apiFetch('/receipt/history', {
            method: 'POST',
            body: JSON.stringify({
              familyGroupId: user?.family_group_id, userId: user?.id, userName: user?.name,
              storeName: storeName || 'Unknown Store',
              receiptDate: receiptDate || localDateString(),
              items: selectedItems.map(i => ({ name: i.name, quantity: i.quantity, unit: i.unit, price: i.price })),
              total: selectedTotal, listId: selectedListId,
              listName: selectedList ? `${selectedList.icon} ${selectedList.name}` : null,
            }),
          });
          loadReceiptHistory();
        } catch (histErr) {
          console.error('Failed to save receipt history:', histErr);
          toast.warning('Items were added, but the receipt could not be saved to history.');
        }
        toast.success(`Added ${itemsToAdd.length} items from receipt as purchased`);
      } else {
        toast.success(`Added ${itemsToAdd.length} items to your list`);
      }
      handleReset();
    } catch (err) {
      // The error toast was already shown by DataContext
      console.error('Add receipt items failed:', err);
    } finally {
      setAdding(false);
    }
  };

  // Re-add from history
  const handleReAddReceipt = useCallback((receipt: ReceiptHistoryRecord) => {
    const reItems: ScannedItem[] = receipt.items.map(item => ({
      name: item.name, quantity: item.quantity, unit: item.unit, price: item.price,
      selected: true, isDuplicate: existingItemNames.has(item.name.toLowerCase().trim()),
    }));
    setReviewSource('readd');
    setScannedItems(reItems);
    setStoreName(receipt.store_name || '');
    setReceiptDate(localDateString());
    setReceiptTotal(receipt.total || null);
    setReceiptSubtotal(null);
    setReceiptTax(null);
    setMatchedItems([]);
    setScanPhase('done');
    setImages([]);
    const dupCount = reItems.filter(i => i.isDuplicate).length;
    if (dupCount > 0) toast.warning(t('receipt.duplicatesFound', language).replace('{count}', String(dupCount)));
    toast.info(t('receipt.reAddLoaded', language).replace('{count}', String(reItems.length)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [existingItemNames, language]);

  const selectedTotal = scannedItems.filter(i => i.selected).reduce((sum, i) => sum + (i.price || 0), 0);
  const selectedCount = scannedItems.filter(i => i.selected).length;
  const allSelected = scannedItems.length > 0 && scannedItems.every(i => i.selected);
  const isScanning = scanPhase === 'resizing' || scanPhase === 'uploading' || scanPhase === 'processing';

  // ─── HOW IT WORKS STEPS ───
  const howItWorksSteps = [
    { icon: ScanLine, label: t('receipt.howScan', language), color: 'text-[#DCF24A] bg-[#1C1C1E]' },
    { icon: ClipboardCheck, label: t('receipt.howReview', language), color: 'text-[#1C1C1E] bg-[#F7BE8A]' },
    { icon: ChartNoAxesCombined, label: t('receipt.howTrack', language), color: 'text-[#1C1C1E] bg-[#DCF24A]' },
  ];

  // ─── FEATURE PREVIEW CARDS (for empty state) ───
  const featureCards = [
    { icon: TrendingUp, title: t('receipt.featureStats', language), desc: t('receipt.featureStatsDesc', language), color: 'text-[#1C1C1E] bg-[#DCF24A]' },
    { icon: BarChart3, title: t('receipt.featurePrices', language), desc: t('receipt.featurePricesDesc', language), color: 'text-[#1C1C1E] bg-[#F7BE8A]' },
    { icon: Search, title: t('receipt.featureSearch', language), desc: t('receipt.featureSearchDesc', language), color: 'text-[#1C1C1E] bg-[#F2B6C6]' },
    { icon: Download, title: t('receipt.featureExport', language), desc: t('receipt.featureExportDesc', language), color: 'text-[#1C1C1E] bg-[#CFE2B0]' },
  ];

  return (
    <div className="p-4 max-w-lg mx-auto">
      {viewerIndex !== null && images.length > 0 && (
        <ZoomableImageViewer
          images={images}
          startIndex={Math.min(viewerIndex, images.length - 1)}
          onClose={closeViewer}
        />
      )}

      {/* ═══════════════════════════ IDLE STATE ═══════════════════════════ */}
      {scanPhase === 'idle' && scannedItems.length === 0 && (
        <div>
          {activeLists.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <div className="flex justify-center mb-4"><GlassTile art="trolley" size={84} /></div>
              <p className="font-display text-2xl text-foreground">No lists available</p>
              <p className="text-sm mt-1">Create a grocery list first, then come back to scan receipts</p>
            </div>
          ) : (
            <>
              {/* ── Premium Scan Hero Card ── */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="glass relative mb-5 rounded-[28px] overflow-hidden"
              >
                <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
                <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleImageUpload} className="hidden" />

                {/* Hero text */}
                <div className="px-5 pt-5 pb-2 text-center">
                  <h1 className="font-display text-3xl text-foreground">{t('receipt.title', language)}</h1>
                  <p className="text-sm text-muted-foreground mt-1 leading-snug max-w-xs mx-auto">
                    {t('receipt.uploadDesc', language)}
                  </p>
                </div>

                {/* Scan frame with lime corners around the big capture button */}
                <div className="relative mx-auto my-4 w-48 h-48 flex items-center justify-center">
                  <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-9 h-9 border-t-[3px] border-l-[3px] border-[#DCF24A] rounded-tl-[22px]" />
                  <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-9 h-9 border-t-[3px] border-r-[3px] border-[#DCF24A] rounded-tr-[22px]" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-9 h-9 border-b-[3px] border-l-[3px] border-[#DCF24A] rounded-bl-[22px]" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-9 h-9 border-b-[3px] border-r-[3px] border-[#DCF24A] rounded-br-[22px]" />
                  <button
                    onClick={() => cameraInputRef.current?.click()}
                    aria-label={t('receipt.camera', language)}
                    className="w-28 h-28 rounded-full bg-[#1C1C1E] text-[#DCF24A] flex flex-col items-center justify-center gap-1 shadow-[0_18px_40px_rgba(28,28,30,0.28)] ring-[6px] ring-[var(--glass-tile)] transition-all active:scale-[0.96] hover:scale-[1.02]"
                  >
                    <Camera className="w-9 h-9" strokeWidth={1.8} />
                    <span className="text-[11px] font-semibold text-white/85">{t('receipt.camera', language)}</span>
                  </button>
                </div>

                {/* Secondary: upload from gallery */}
                <div className="flex justify-center px-5 pb-4">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-full font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] glass-tile bg-[var(--glass-tile)] text-foreground hover:bg-foreground/10"
                  >
                    <Upload className="w-4 h-4" />
                    {t('receipt.gallery', language)}
                  </button>
                </div>

                {/* Info note */}
                <div
                  className="flex items-center gap-2 mx-5 mb-5 px-3.5 py-2 rounded-full bg-highlight/40"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-foreground flex-shrink-0" />
                  <p className="text-[11px] text-muted-foreground leading-tight">
                    {t('receipt.autoPurchased', language)}
                  </p>
                </div>
              </motion.div>

              {/* ── Stats Dashboard (always visible) ── */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.12 }}
              >
                {hasHistory ? (
                  <ReceiptStats receipts={receiptHistory} />
                ) : (
                  /* Empty stats preview */
                  <div className="mb-5">
                    <h2 className="font-display text-xl text-foreground mb-3 flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-foreground" />
                      {t('receipt.statsTitle', language)}
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { label: t('receipt.statsMonthlySpend', language), color: 'bg-[#DCF24A]' },
                        { label: t('receipt.statsReceipts', language), color: 'bg-[#F7BE8A]' },
                        { label: t('receipt.statsAvgTrip', language), color: 'bg-[#F2B6C6]' },
                        { label: t('receipt.statsItems', language), color: 'bg-[#CFE2B0]' },
                      ].map((s, i) => (
                        <div key={i} className="glass rounded-[24px] p-3.5 opacity-60">
                          <div className="flex items-center gap-2 mb-1">
                            <div className={`w-6 h-6 rounded-full ${s.color}`} />
                            <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">{s.label}</span>
                          </div>
                          <p className="font-display text-2xl text-muted-foreground/50">--</p>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-center text-muted-foreground/60 mt-2 italic">
                      {t('receipt.statsEmptyHint', language)}
                    </p>
                  </div>
                )}
              </motion.div>

              {/* ── Feature Unlock Cards (only when no history) ── */}
              {!hasHistory && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: 0.16 }}
                  className="mb-5"
                >
                  <h2 className="font-display text-xl text-foreground mb-3 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-foreground" />
                    {t('receipt.unlockFeatures', language)}
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    {featureCards.map((card, i) => {
                      const CardIcon = card.icon;
                      return (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: 0.2 + i * 0.06 }}
                          className="glass rounded-[24px] p-3.5"
                        >
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center mb-2 ${card.color}`}>
                            <CardIcon className="w-4 h-4" />
                          </div>
                          <p className="text-xs font-semibold text-foreground">{card.title}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5 leading-snug">{card.desc}</p>
                        </motion.div>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* ── Price Comparison (when history exists) ── */}
              {hasHistory && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: 0.16 }}
                >
                  <PriceComparison receipts={receiptHistory} />
                </motion.div>
              )}

              {/* ── Receipt History (always visible, with empty state inside) ── */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.2 }}
              >
                {hasHistory ? (
                  <ReceiptHistorySection
                    receipts={receiptHistory}
                    onRefresh={loadReceiptHistory}
                    onReAddReceipt={handleReAddReceipt}
                    loading={loadingHistory}
                  />
                ) : (
                  /* Empty history state */
                  <div className="mt-2">
                    <div className="flex items-center gap-2 mb-3">
                      <Receipt className="w-4 h-4 text-foreground" />
                      <h2 className="font-display text-xl text-foreground">{t('receipt.historyTitle', language)}</h2>
                    </div>
                    <div className="glass rounded-[28px] border-dashed p-6 text-center">
                      <div className="w-12 h-12 rounded-full glass-tile bg-[var(--glass-tile)] flex items-center justify-center mx-auto mb-3">
                        <Receipt className="w-6 h-6 text-foreground/50" />
                      </div>
                      <p className="text-sm font-medium text-muted-foreground">
                        {t('receipt.historyEmpty', language)}
                      </p>
                      <p className="text-xs text-muted-foreground/60 mt-1">
                        {t('receipt.historyEmptyHint', language)}
                      </p>
                    </div>
                  </div>
                )}
              </motion.div>

              {/* Tip */}
              <p className="text-[11px] text-center text-muted-foreground mt-5">
                {t('receipt.photoTip', language)}
              </p>
            </>
          )}
        </div>
      )}

      {/* ═══════════════════════════ REVIEW IMAGES (before scan) ═══════════════════════════ */}
      {scanPhase === 'review_images' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
          <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleImageUpload} className="hidden" />

          <div className="flex items-center justify-between">
            <h1 className="font-display text-3xl text-foreground flex items-center gap-2">
              <Layers className="w-5 h-5 text-foreground" />
              {t('receipt.pagesCount', language).replace('{count}', String(images.length))}
            </h1>
            <button onClick={handleReset} className="text-xs px-3 py-1.5 rounded-full glass-tile bg-[var(--glass-tile)] text-foreground hover:bg-foreground/10 flex items-center gap-1">
              <X className="w-3.5 h-3.5" />
              {t('receipt.clear', language)}
            </button>
          </div>

          <p className="text-xs text-muted-foreground -mt-2">{t('receipt.multiPageHint', language)}</p>

          {/* Thumbnail grid */}
          <div className="grid grid-cols-3 gap-2.5">
            {images.map((img, i) => (
              <div key={i} className="relative aspect-[3/4] rounded-[20px] overflow-hidden border border-[var(--glass-border)] shadow-[var(--glass-shadow)]">
                <button type="button" onClick={() => setViewerIndex(i)} aria-label={`View page ${i + 1} full screen`} className="block w-full h-full cursor-zoom-in">
                  <img src={img} alt={`Page ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
                </button>
                <span className="pointer-events-none absolute bottom-1.5 left-1.5 min-w-5 h-5 px-1.5 flex items-center justify-center bg-[#DCF24A] text-[#1C1C1E] rounded-full text-[10px] font-bold">{i + 1}</span>
                <button onClick={() => removeImage(i)} aria-label={`Remove page ${i + 1}`} className="absolute top-1 right-1 p-1 bg-black/60 rounded-full text-white hover:bg-black/80">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            {/* Add more tile (hidden at the page limit) */}
            <button onClick={() => fileInputRef.current?.click()}
              disabled={atPageLimit}
              aria-disabled={atPageLimit}
              className="aspect-[3/4] rounded-[20px] border-2 border-dashed border-foreground/25 bg-[var(--glass-tile)] flex flex-col items-center justify-center gap-1 text-foreground hover:bg-foreground/5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent">
              <Plus className="w-6 h-6" />
              <span className="text-[10px] font-medium">
                {atPageLimit ? `Max ${MAX_PAGES} pages` : t('receipt.addPage', language)}
              </span>
            </button>
          </div>

          {/* Camera + Scan */}
          <div className="flex gap-3">
            <button onClick={() => cameraInputRef.current?.click()}
              disabled={atPageLimit}
              className="flex-1 py-3 rounded-full font-semibold flex items-center justify-center gap-2 glass-tile bg-[var(--glass-tile)] text-foreground hover:bg-foreground/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              <Camera className="w-4 h-4" />
              {t('receipt.camera', language)}
            </button>
            <button onClick={() => performScanAll(images)} disabled={images.length === 0}
              className="flex-[2] py-3 bg-[#1C1C1E] text-white rounded-full font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-all active:scale-[0.98] shadow-[0_12px_28px_rgba(28,28,30,0.22)]">
              <ScanLine className="w-4 h-4 text-[#DCF24A]" />
              {images.length > 1
                ? t('receipt.scanPages', language).replace('{count}', String(images.length))
                : t('receipt.scanReceipt', language)}
            </button>
          </div>
        </motion.div>
      )}

      {/* ═══════════════════════════ SCANNING ═══════════════════════════ */}
      {isScanning && (
        <div className="text-center py-16">
          {images.length > 0 && (
            <div className="mb-6 relative inline-block p-3">
              <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-8 h-8 border-t-[3px] border-l-[3px] border-[#DCF24A] rounded-tl-[20px]" />
              <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-8 h-8 border-t-[3px] border-r-[3px] border-[#DCF24A] rounded-tr-[20px]" />
              <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-8 h-8 border-b-[3px] border-l-[3px] border-[#DCF24A] rounded-bl-[20px]" />
              <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-8 h-8 border-b-[3px] border-r-[3px] border-[#DCF24A] rounded-br-[20px]" />
              <img src={images[0]} alt="Receipt" className="w-48 h-64 object-cover rounded-[18px] opacity-60" loading="lazy" />
              {images.length > 1 && (
                <span className="absolute top-5 left-5 px-2.5 py-0.5 bg-[#DCF24A] text-[#1C1C1E] rounded-full text-xs font-semibold">
                  {t('receipt.pagesCount', language).replace('{count}', String(images.length))}
                </span>
              )}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="glass-strong rounded-[22px] px-4 py-3">
                  <Loader2 className="w-8 h-8 text-foreground animate-spin mx-auto mb-2" />
                  <p className="text-xs font-medium text-foreground">
                    {scanPhase === 'resizing' && t('receipt.resizing', language)}
                    {scanPhase === 'uploading' && t('receipt.scanning', language)}
                    {scanPhase === 'processing' && t('receipt.processing', language)}
                  </p>
                </div>
              </div>
            </div>
          )}
          {images.length === 0 && (
            <>
              <div className="w-20 h-20 rounded-full bg-[#1C1C1E] flex items-center justify-center mx-auto mb-4">
                <Loader2 className="w-9 h-9 text-[#DCF24A] animate-spin" />
              </div>
              <p className="font-display text-2xl text-foreground">{t('receipt.scanning', language)}</p>
            </>
          )}
          <p className="text-sm text-muted-foreground mt-2">{t('receipt.processing', language)}</p>
          <div className="mt-6 flex justify-center gap-2">
            {['resizing', 'uploading', 'processing'].map((step, i) => {
              const steps = ['resizing', 'uploading', 'processing'];
              const currentIdx = steps.indexOf(scanPhase);
              return (
                <div
                  key={step}
                  className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                    i < currentIdx ? 'bg-foreground' : i === currentIdx ? 'bg-[#DCF24A] ring-2 ring-foreground/70 animate-pulse' : 'bg-foreground/15'
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* ═══════════════════════════ NOT A RECEIPT ═══════════════════════════ */}
      {scanPhase === 'not_receipt' && (
        <div className="text-center py-12">
          {images.length > 0 && <img src={images[0]} alt="Uploaded" className="w-32 h-40 object-cover rounded-[20px] mx-auto mb-4 opacity-50" loading="lazy" />}
          <AlertTriangle className="w-12 h-12 text-warning mx-auto mb-4" />
          <p className="font-display text-2xl text-foreground mb-2">{t('receipt.notReceipt', language)}</p>
          <button onClick={handleReset} className="mt-4 px-6 py-2.5 bg-primary text-primary-foreground rounded-full font-medium hover:opacity-90 flex items-center gap-2 mx-auto">
            <RotateCcw className="w-4 h-4" />
            {t('receipt.retake', language)}
          </button>
        </div>
      )}

      {/* ═══════════════════════════ ERROR ═══════════════════════════ */}
      {scanPhase === 'error' && (
        <div className="text-center py-12">
          <AlertTriangle className="w-12 h-12 text-destructive mx-auto mb-4" />
          <p className="font-display text-2xl text-foreground mb-2">{t('receipt.error', language)}</p>
          <p className="text-sm text-muted-foreground mb-4 max-w-xs mx-auto">{errorMessage}</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
            {images.length > 0 && (
              <button onClick={handleRetry} className="px-6 py-2.5 bg-primary text-primary-foreground rounded-full font-medium hover:opacity-90 flex items-center gap-2">
                <RefreshCw className="w-4 h-4" />
                Retry
              </button>
            )}
            <button onClick={handleReset} className="px-6 py-2.5 glass-tile bg-[var(--glass-tile)] text-foreground rounded-full font-medium hover:bg-foreground/10 flex items-center gap-2">
              <RotateCcw className="w-4 h-4" />
              {t('receipt.retake', language)}
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════════════════ SCANNED RESULTS ═══════════════════════════ */}
      {scanPhase === 'done' && scannedItems.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          {/* Title */}
          <h1 className="font-display text-3xl text-foreground">{t('receipt.title', language)}</h1>

          {/* Image preview — thumbnail strip of all scanned pages */}
          {images.length > 0 && (
            <div className="relative">
              {images.length === 1 ? (
                <button type="button" onClick={() => setViewerIndex(0)} aria-label="View receipt full screen" className="block w-full cursor-zoom-in">
                  <img src={images[0]} alt="Receipt" className="w-full h-40 object-cover rounded-[24px] border border-[var(--glass-border)]" loading="lazy" />
                </button>
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {images.map((img, i) => (
                    <button type="button" key={i} onClick={() => setViewerIndex(i)} aria-label={`View page ${i + 1} full screen`} className="relative flex-shrink-0 cursor-zoom-in">
                      <img src={img} alt={`Page ${i + 1}`} className="w-28 h-40 object-cover rounded-[20px] border border-[var(--glass-border)]" loading="lazy" />
                      <span className="absolute bottom-1.5 left-1.5 min-w-5 h-5 px-1.5 flex items-center justify-center bg-[#DCF24A] text-[#1C1C1E] rounded-full text-[10px] font-bold">{i + 1}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="pointer-events-none absolute bottom-2.5 right-2.5 px-2.5 py-1 bg-[#1C1C1E] text-[#DCF24A] rounded-full text-xs font-semibold flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                {images.length > 1
                  ? t('receipt.mergedFrom', language).replace('{count}', String(images.length))
                  : 'AI Scanned'}
              </div>
            </div>
          )}

          {/* Store info */}
          <div className="glass rounded-[28px] p-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="receipt-store-name" className="text-xs text-muted-foreground">{t('receipt.store', language)}</label>
                <input id="receipt-store-name" value={storeName} onChange={e => setStoreName(e.target.value)} placeholder="Store name"
                  className="block font-medium text-sm text-foreground w-full bg-transparent outline-none mt-0.5" />
              </div>
              <div>
                <label htmlFor="receipt-date" className="text-xs text-muted-foreground">{t('receipt.date', language)}</label>
                <input id="receipt-date" type="date" value={receiptDate} onChange={e => setReceiptDate(e.target.value)}
                  className="block font-medium text-sm text-foreground w-full bg-transparent outline-none mt-0.5" />
              </div>
            </div>
          </div>

          {/* Purchased badge (scans) / reminder note (re-adding from history) */}
          {reviewSource === 'scan' ? (
            <div className="flex items-center gap-2 px-3.5 py-2 bg-highlight text-highlight-foreground rounded-full">
              <Check className="w-4 h-4 flex-shrink-0" />
              <span className="text-xs font-medium">
                {t('receipt.autoPurchased', language)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3.5 py-2.5 glass rounded-[20px]">
              <ShoppingBag className="w-4 h-4 text-foreground flex-shrink-0" />
              <span className="text-xs text-foreground font-medium">
                These items will be added to your list to buy again. They won't count as spending until you buy them.
              </span>
            </div>
          )}

          {/* Duplicate warning */}
          {duplicateCount > 0 && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2 px-3.5 py-2 bg-[#F7BE8A]/35 rounded-[20px] border border-[#F7BE8A]/60">
              <AlertCircle className="w-4 h-4 text-warning flex-shrink-0" />
              <span className="text-xs text-warning font-medium">
                {t('receipt.duplicateWarning', language).replace('{count}', String(duplicateCount))}
              </span>
            </motion.div>
          )}

          {/* Select list */}
          <div>
            <label htmlFor="receipt-target-list" className="block text-sm font-medium text-foreground/80 mb-1">Add to list</label>
            <select id="receipt-target-list" value={selectedListId} onChange={e => setSelectedListId(e.target.value)}
              className="w-full px-4 py-2.5 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:border-foreground/40 outline-none">
              {activeLists.map(list => (
                <option key={list.id} value={list.id}>{list.icon} {list.name}</option>
              ))}
            </select>
          </div>

          {/* Items header */}
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-foreground">
              {t('receipt.itemsFound', language).replace('{count}', String(scannedItems.length))}
            </p>
            <button onClick={toggleAll} className="text-xs px-3 py-1.5 rounded-full glass-tile bg-[var(--glass-tile)] text-foreground hover:bg-foreground/10 font-medium flex items-center gap-1">
              {allSelected ? (<><Square className="w-3.5 h-3.5" />{t('receipt.deselectAll', language)}</>) :
                (<><CheckCheck className="w-3.5 h-3.5" />{t('receipt.selectAll', language)}</>)}
            </button>
          </div>

          {/* Items */}
          <div className="glass rounded-[28px] p-2 space-y-1.5">
            <AnimatePresence>
              {scannedItems.map((item, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }} transition={{ delay: i * 0.03 }}
                  className={`flex items-center gap-3 p-2.5 rounded-[22px] border transition-all ${
                    item.selected
                      ? item.isDuplicate ? 'bg-[#F7BE8A]/20 border-[#F7BE8A]/60'
                        : 'bg-[var(--glass-tile)] border-[var(--glass-border)]'
                      : 'bg-transparent border-transparent opacity-50'
                  }`}>
                  <button onClick={() => toggleItem(i)}
                    role="checkbox"
                    aria-checked={item.selected}
                    aria-label={`Include ${item.name || 'item'}`}
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                      item.selected ? 'bg-[#DCF24A] border-[#1C1C1E]' : 'border-foreground/25'
                    }`}>
                    {item.selected && <Check className="w-3.5 h-3.5 text-[#1C1C1E]" strokeWidth={3} />}
                  </button>
                  <GlassTile art={artForItem(item.name)} size={40} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <input value={item.name} onChange={e => updateScannedItem(i, 'name', e.target.value)}
                        placeholder="Item name" aria-label="Item name" className="font-medium text-sm w-full bg-transparent outline-none text-foreground" />
                      {item.isDuplicate && (
                        <span className="flex-shrink-0 px-2 py-0.5 text-[10px] font-semibold bg-[#F7BE8A] text-[#1C1C1E] rounded-full">
                          {t('receipt.duplicate', language)}
                        </span>
                      )}
                      {item.lowConfidence && (
                        <span className="flex-shrink-0 px-2 py-0.5 text-[10px] font-semibold bg-[#F2B6C6] text-[#1C1C1E] rounded-full flex items-center gap-0.5">
                          <AlertCircle className="w-2.5 h-2.5" />
                          {t('receipt.review', language)}
                        </span>
                      )}
                    </div>
                    {item.local_name && <p className="text-xs text-muted-foreground">{item.local_name}</p>}
                    <div className="flex items-center gap-2 mt-1">
                      <input type="number" value={item.quantity}
                        onChange={e => updateScannedItem(i, 'quantity', parseFloat(e.target.value) || 0)}
                        aria-label={`Quantity of ${item.name || 'item'}`}
                        className="w-14 text-xs px-2.5 py-1 rounded-full bg-foreground/[0.06] outline-none text-foreground" step="0.1" min="0" />
                      <select value={item.unit} onChange={e => updateScannedItem(i, 'unit', e.target.value)}
                        aria-label={`Unit of ${item.name || 'item'}`}
                        className="text-xs px-2.5 py-1 rounded-full bg-foreground/[0.06] outline-none text-foreground">
                        <option value="pieces">pieces</option>
                        <option value="kg">kg</option>
                        <option value="g">g</option>
                        <option value="liter">liter</option>
                        <option value="ml">ml</option>
                        <option value="pack">pack</option>
                        <option value="dozen">dozen</option>
                        <option value="bundle">bundle</option>
                      </select>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0 flex items-start gap-1">
                    <div>
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-muted-foreground">{currencySymbol}</span>
                        <input type="number" value={item.price}
                          onChange={e => updateScannedItem(i, 'price', parseFloat(e.target.value) || 0)}
                          aria-label={`Total price of ${item.name || 'item'}`}
                          title="Line total for the whole quantity"
                          className="w-16 text-sm font-medium text-right px-2 py-1 rounded-full bg-foreground/[0.06] outline-none text-foreground"
                          step="0.01" min="0" />
                      </div>
                    </div>
                    <button onClick={() => removeItem(i)} aria-label={`Remove ${item.name || 'item'}`} className="p-1 text-muted-foreground hover:text-destructive transition-colors mt-0.5">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Auto-matched to active lists */}
          {matchedItems.length > 0 && (
            <div className="mt-4 rounded-[28px] glass p-4">
              <p className="text-sm font-medium text-success mb-2">
                ✓ {matchedItems.length} item{matchedItems.length > 1 ? 's' : ''} found on your list
              </p>
              {matchedItems.map((m, idx) => (
                <div key={m?.itemId ?? idx} className="flex items-center gap-2 text-sm text-foreground/80 py-1">
                  <span className="text-success">✓</span>
                  <span>{m?.itemName}</span>
                  <span className="text-muted-foreground">→ {m?.listName}</span>
                  <span className="ml-auto text-xs text-muted-foreground/70">{Math.round((Number(m?.confidence) || 0) * 100)}% match</span>
                </div>
              ))}
              <p className="text-xs text-muted-foreground mt-2">These receipt items look like things already on your list.</p>
            </div>
          )}

          {/* Add manual */}
          <button onClick={addManualItem}
            className="w-full py-2.5 border-2 border-dashed border-foreground/20 rounded-full text-sm text-muted-foreground hover:text-foreground hover:border-foreground/40 flex items-center justify-center gap-2 transition-colors">
            <Plus className="w-4 h-4" />
            {t('receipt.addManual', language)}
          </button>

          {/* Breakdown: subtotal / tax / receipt total */}
          {(receiptSubtotal != null || receiptTax != null || receiptTotal != null) && (
            <div className="glass rounded-[28px] p-4 space-y-1.5">
              {receiptSubtotal != null && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t('receipt.subtotal', language)}</span>
                  <span className="text-foreground">{fmtMoney(receiptSubtotal)}</span>
                </div>
              )}
              {receiptTax != null && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t('receipt.tax', language)}</span>
                  <span className="text-foreground">{fmtMoney(receiptTax)}</span>
                </div>
              )}
              {receiptTotal != null && (
                <div className="flex items-center justify-between text-sm font-semibold border-t border-[var(--glass-border)] pt-1.5">
                  <span className="text-foreground">{t('receipt.receiptTotal', language)}</span>
                  <span className="text-foreground">{fmtMoney(receiptTotal)}</span>
                </div>
              )}
            </div>
          )}

          {/* Budget impact preview */}
          {reviewSource === 'scan' && monthlyBudget != null && monthlyBudget > 0 && (() => {
            const amount = receiptTotal ?? selectedTotal;
            const pct = (amount / monthlyBudget) * 100;
            const over = amount > monthlyBudget;
            const tone = over ? 'text-destructive bg-destructive/10'
              : pct >= 80 ? 'text-warning bg-[#F7BE8A]/30'
              : 'text-highlight-foreground bg-highlight';
            return (
              <div className={`flex items-center gap-2 px-3.5 py-2.5 rounded-[20px] ${tone}`}>
                <Wallet className="w-4 h-4 flex-shrink-0" />
                <span className="text-xs font-medium">
                  {t('receipt.budgetImpact', language)
                    .replace('{amount}', fmtMoney(amount))
                    .replace('{pct}', pct.toFixed(0))
                    .replace('{budget}', fmtMoney(monthlyBudget))}
                </span>
              </div>
            );
          })()}

          {/* Total + confirm */}
          <div className="glass-strong rounded-[28px] p-4 shadow-[var(--glass-shadow)]">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm text-muted-foreground">{t('receipt.itemsTotal', language)} ({selectedCount})</span>
                <p className="font-display text-3xl text-foreground">{fmtMoney(selectedTotal)}</p>
                {receiptTotal != null && Math.abs(receiptTotal - selectedTotal) > 1 && (
                  <p className="text-xs text-warning mt-0.5">{t('receipt.totalMismatch', language)}</p>
                )}
              </div>
              <button onClick={handleAddItems} disabled={adding || selectedCount === 0}
                className="px-6 py-3 bg-primary text-primary-foreground font-semibold rounded-full hover:opacity-90 disabled:opacity-60 flex items-center gap-2">
                {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {t('receipt.confirm', language)}
              </button>
            </div>
          </div>

          {/* Rescan */}
          <button onClick={handleReset}
            className="w-full py-2 text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-2">
            <RotateCcw className="w-3.5 h-3.5" />
            {t('receipt.retake', language)}
          </button>
        </motion.div>
      )}
    </div>
  );
}