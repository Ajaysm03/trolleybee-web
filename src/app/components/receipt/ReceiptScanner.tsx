import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  Camera, X, Check, Loader2, Plus, RotateCcw, AlertTriangle, ShoppingBag, AlertCircle,
  RefreshCw, ArrowRight, ScanLine, ChevronLeft, Trash2, Image as ImageIcon,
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
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ReceiptStats } from './ReceiptStats';
import { ReceiptHistorySection, ReceiptArtTile, receiptMeta, formatReceiptDate } from './ReceiptHistorySection';
import { PriceComparison } from './PriceComparison';
import { GlassTile, artForItem, artForListIcon } from '../glass/GlassArt';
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

  /** Camera-style frame: glass card, ink corner brackets and a sweeping lime scan line. */
function ScanFrame({ children, label }: { children: React.ReactNode; label?: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <div
      role={label ? 'img' : undefined}
      aria-label={label}
      className="relative h-[290px] rounded-[32px] bg-white/[0.32] dark:bg-white/[0.06] border border-[var(--glass-border)] overflow-hidden flex items-center justify-center"
      style={{ backdropFilter: 'blur(28px)', WebkitBackdropFilter: 'blur(28px)' }}
    >
      {children}
      <span aria-hidden="true" className="pointer-events-none absolute left-7 top-6 w-[34px] h-[34px] border-l-[3px] border-t-[3px] border-foreground rounded-tl-[14px]" />
      <span aria-hidden="true" className="pointer-events-none absolute right-7 top-6 w-[34px] h-[34px] border-r-[3px] border-t-[3px] border-foreground rounded-tr-[14px]" />
      <span aria-hidden="true" className="pointer-events-none absolute left-7 bottom-6 w-[34px] h-[34px] border-l-[3px] border-b-[3px] border-foreground rounded-bl-[14px]" />
      <span aria-hidden="true" className="pointer-events-none absolute right-7 bottom-6 w-[34px] h-[34px] border-r-[3px] border-b-[3px] border-foreground rounded-br-[14px]" />
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute left-9 right-9 h-[3px] rounded-full bg-[#DCF24A] shadow-[0_0_18px_6px_rgba(220,242,74,0.55)]"
        initial={{ top: '14%' }}
        animate={reduceMotion ? { top: '48%' } : { top: ['14%', '82%', '14%'] }}
        transition={reduceMotion ? { duration: 0 } : { duration: 3.2, ease: 'easeInOut', repeat: Infinity }}
      />
    </div>
  );
}

  /** A blank paper receipt (decoration only — no made-up text). */
function PaperReceipt() {
  return (
    <div aria-hidden="true" className="w-[168px] h-[236px] px-3.5 py-4 bg-white rounded-md -rotate-[4deg] shadow-[0_20px_40px_rgba(60,40,60,0.18)] flex flex-col gap-[9px]">
      <span className="self-center w-[70%] h-[7px] rounded-[3px] bg-[#1C1C1E]" />
      <span className="self-center w-[45%] h-1 rounded-[3px] bg-[#C9C3C0]" />
      <span className="h-px bg-[repeating-linear-gradient(90deg,#C9C9CF_0_4px,transparent_4px_7px)]" />
      {[78, 64, 70, 52, 60].map((w, i) => (
        <span key={i} className="flex justify-between gap-3">
          <span className="h-1 rounded-[3px] bg-[#C9C3C0]" style={{ width: `${w}%` }} />
          <span className="w-[18%] h-1 rounded-[3px] bg-[#C9C3C0]" />
        </span>
      ))}
      <span className="h-px bg-[repeating-linear-gradient(90deg,#C9C9CF_0_4px,transparent_4px_7px)]" />
      <span className="flex justify-between">
        <span className="w-[30%] h-[6px] rounded-[3px] bg-[#1C1C1E]" />
        <span className="w-[26%] h-[6px] rounded-[3px] bg-[#1C1C1E]" />
      </span>
    </div>
  );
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
  // Which review row has its editor open (null = none)
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  // "See all" receipt history view, and the receipt to open there
  const [showHistory, setShowHistory] = useState(false);
  const [historyFocusId, setHistoryFocusId] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();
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
    setEditingIndex(scannedItems.length);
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
    setReviewSource('scan'); setEditingIndex(null);
  };

  // From the error card: skip scanning and type the receipt's items in by hand
  const startManualEntry = () => {
    clearProcessingTimer();
    setReviewSource('scan');
    setErrorMessage('');
    setStoreName('');
    setReceiptDate(localDateString());
    setReceiptTotal(null); setReceiptSubtotal(null); setReceiptTax(null);
    setMatchedItems([]);
    setScannedItems([{ name: '', quantity: 1, unit: 'pieces', price: 0, selected: true }]);
    setEditingIndex(0);
    setScanPhase('done');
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

  // ─── Shared looks (from the Orchard Glass design pages) ───
  // Big dark pill with a lime icon circle on the left (Camera, Try another photo…)
  const darkPill = 'h-[58px] pl-[7px] pr-5 rounded-full bg-[#1C1C1E] text-white text-base font-medium flex items-center gap-3 transition-transform active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100';
  const darkPillIcon = 'w-11 h-11 flex-shrink-0 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center';
  // Light glass pill with a white icon circle (Gallery)
  const lightPill = 'h-[58px] pl-[7px] pr-5 rounded-full bg-[var(--glass-strong)] border border-[var(--glass-border)] text-foreground text-base font-medium flex items-center gap-3 transition-transform active:scale-[0.98] disabled:opacity-50';
  const lightPillIcon = 'w-11 h-11 flex-shrink-0 rounded-full bg-white text-[#1C1C1E] dark:bg-white/15 dark:text-foreground flex items-center justify-center';
  // Plain glass pill (secondary actions)
  const glassPill = 'h-[54px] rounded-full bg-[var(--glass-strong)] border border-[var(--glass-border)] text-foreground text-base font-medium flex items-center justify-center gap-2 hover:bg-foreground/5 transition-colors disabled:opacity-50';
  const roundGlassBtn = 'flex-shrink-0 w-11 h-11 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] text-foreground flex items-center justify-center hover:bg-foreground/10 transition-colors';
  const sectionHeading = 'text-[13px] font-medium uppercase tracking-[0.04em] text-muted-foreground';

  const recentReceipts = receiptHistory.slice(0, 3);
  const openHistory = (receiptId: string | null = null) => {
    setHistoryFocusId(receiptId);
    setShowHistory(true);
    window.scrollTo({ top: 0 });
  };

  // Budget line under the list picker (scan only)
  const budgetLine = (() => {
    if (reviewSource !== 'scan') return null;
    if (monthlyBudget == null || monthlyBudget <= 0) return { chip: null as null | { text: string; tone: string }, text: t('receipt.autoPurchased', language) };
    const amount = receiptTotal ?? selectedTotal;
    const pct = (amount / monthlyBudget) * 100;
    const over = amount > monthlyBudget;
    const tone = over ? 'bg-destructive text-white'
      : pct >= 80 ? 'bg-[#F7BE8A] text-[#1C1C1E]'
      : 'bg-[#DCF24A] text-[#1C1C1E]';
    const rest = t('receipt.budgetImpact', language)
      .replace('{amount} · ', '')
      .replace('{amount}', '')
      .replace('{pct}', pct.toFixed(0))
      .replace('{budget}', fmtMoney(monthlyBudget));
    return { chip: { text: fmtMoney(amount), tone }, text: `${rest}. ${t('receipt.autoPurchased', language)}` };
  })();

  const pageInputs = (
    <>
      <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleImageUpload} className="hidden" />
    </>
  );

  return (
    <div className="px-4 pt-2 pb-4 max-w-lg mx-auto">
      {pageInputs}
      {viewerIndex !== null && images.length > 0 && (
        <ZoomableImageViewer
          images={images}
          startIndex={Math.min(viewerIndex, images.length - 1)}
          onClose={closeViewer}
        />
      )}

      {/* ═══════════════════════════ RECEIPT HISTORY (See all) ═══════════════════════════ */}
      {scanPhase === 'idle' && scannedItems.length === 0 && showHistory && (
        <div className="flex flex-col gap-3">
          <ReceiptHistorySection
            receipts={receiptHistory}
            onRefresh={loadReceiptHistory}
            onReAddReceipt={(r) => { setShowHistory(false); handleReAddReceipt(r); }}
            loading={loadingHistory}
            onBack={() => setShowHistory(false)}
            initialExpandedId={historyFocusId}
          />
          {hasHistory && (
            <div className="mt-3 flex flex-col gap-3">
              <ReceiptStats receipts={receiptHistory} />
              <PriceComparison receipts={receiptHistory} />
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════ IDLE STATE ═══════════════════════════ */}
      {scanPhase === 'idle' && scannedItems.length === 0 && !showHistory && (
        <div className="flex flex-col gap-4">
          <div className="px-1">
            <h1 className="page-title">{t('receipt.title', language)}</h1>
            <p className="mt-1.5 text-[15px] leading-[1.45] text-muted-foreground">
              {activeLists.length === 0
                ? 'Create a grocery list first, then come back to scan receipts'
                : t('receipt.uploadDesc', language)}
            </p>
          </div>

          {activeLists.length === 0 ? (
            <div className="glass rounded-[32px] px-5 py-8 flex flex-col items-center text-center gap-2 glass-rise">
              <GlassTile art="trolley" size={72} radius={26} />
              <p className="mt-1 text-[22px] leading-tight font-medium tracking-[-0.01em] text-foreground">No lists available</p>
            </div>
          ) : (
            <>
              <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}>
                <ScanFrame>
                  <PaperReceipt />
                </ScanFrame>
              </motion.div>

              <div className="flex gap-2.5">
                <button type="button" onClick={() => cameraInputRef.current?.click()} className={`flex-1 min-w-0 ${darkPill}`}>
                  <span className={darkPillIcon}><Camera className="w-5 h-5" /></span>
                  <span className="truncate">{t('receipt.camera', language)}</span>
                </button>
                <button type="button" onClick={() => fileInputRef.current?.click()} className={`flex-1 min-w-0 ${lightPill}`}>
                  <span className={lightPillIcon}><ImageIcon className="w-5 h-5" /></span>
                  <span className="truncate">{t('receipt.gallery', language)}</span>
                </button>
              </div>

              {/* Recent receipts */}
              <div className="mx-1 mt-1 flex items-center justify-between">
                <h2 className={sectionHeading}>{t('receipt.historyTitle', language)}</h2>
                {hasHistory && (
                  <button
                    type="button"
                    onClick={() => openHistory(null)}
                    className="h-11 flex items-center text-sm font-medium text-foreground underline underline-offset-[3px] hover:opacity-70"
                  >
                    {t('receipt.historyTitle', language)} ({receiptHistory.length})
                  </button>
                )}
              </div>

              {loadingHistory && !hasHistory && (
                <div className="glass h-16 rounded-[24px] flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              )}

              {!loadingHistory && !hasHistory && (
                <div className="glass rounded-[24px] px-3 pr-[18px] py-3 flex items-center gap-3">
                  <GlassTile art="notepad" size={42} radius={14} />
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="text-base font-medium text-foreground">{t('receipt.historyEmpty', language)}</span>
                    <span className="text-xs text-muted-foreground">{t('receipt.historyEmptyHint', language)}</span>
                  </span>
                </div>
              )}

              {recentReceipts.map((r, i) => (
                <motion.button
                  key={r.id}
                  type="button"
                  onClick={() => openHistory(r.id)}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.08 * (i + 1), ease: [0.2, 0.8, 0.2, 1] }}
                  className="glass h-16 pl-3 pr-[18px] rounded-[24px] flex items-center gap-3 text-left"
                >
                  <ReceiptArtTile receipt={r} size={42} />
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="text-base font-medium text-foreground truncate">{r.store_name}</span>
                    <span className="text-xs text-muted-foreground truncate">{receiptMeta(r)}</span>
                  </span>
                  <span className="text-base font-medium text-foreground flex-shrink-0">
                    {new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(r.total) || 0)}
                  </span>
                </motion.button>
              ))}
            </>
          )}
        </div>
      )}

      {/* ═══════════════════════════ REVIEW IMAGES (before scan) ═══════════════════════════ */}
      {scanPhase === 'review_images' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={handleReset} aria-label={t('receipt.clear', language)} className={roundGlassBtn}>
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[26px] leading-[1.1] font-light tracking-[-0.02em] text-foreground">
                {t('receipt.pagesCount', language).replace('{count}', String(images.length))}
              </h1>
              <p className="mt-0.5 text-[13px] text-muted-foreground">{t('receipt.multiPageHint', language)}</p>
            </div>
          </div>

          {/* Pages as little paper cards, plus "Add page" */}
          <div className="flex flex-wrap gap-2.5">
            {images.map((img, i) => (
              <div key={i} className={`relative w-[72px] h-24 ${i % 2 === 0 ? '-rotate-3' : 'rotate-2'}`}>
                <button
                  type="button"
                  onClick={() => setViewerIndex(i)}
                  aria-label={`View page ${i + 1} full screen`}
                  className="block w-full h-full rounded-2xl overflow-hidden bg-white shadow-[0_10px_22px_rgba(120,70,80,0.14)] cursor-zoom-in"
                >
                  <img src={img} alt={`Page ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
                </button>
                <span className="pointer-events-none absolute bottom-1.5 left-1.5 min-w-5 h-5 px-1.5 flex items-center justify-center bg-[#DCF24A] text-[#1C1C1E] rounded-full text-[10px] font-bold">{i + 1}</span>
                <button
                  type="button"
                  onClick={() => removeImage(i)}
                  aria-label={`Remove page ${i + 1}`}
                  className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-[#1C1C1E] text-white flex items-center justify-center shadow"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={atPageLimit}
              aria-disabled={atPageLimit}
              className="flex-1 min-w-[120px] h-24 rounded-[20px] border-[1.5px] border-dashed border-foreground/30 bg-[var(--glass-tile)] text-sm font-medium text-foreground flex flex-col items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="w-8 h-8 rounded-full bg-[#1C1C1E] text-[#DCF24A] flex items-center justify-center">
                <Plus className="w-4 h-4" strokeWidth={2.4} />
              </span>
              {atPageLimit ? `Max ${MAX_PAGES} pages` : t('receipt.addPage', language)}
            </button>
          </div>

          {/* Camera + Scan */}
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={atPageLimit}
              className={`flex-1 min-w-0 ${lightPill}`}
            >
              <span className={lightPillIcon}><Camera className="w-5 h-5" /></span>
              <span className="truncate">{t('receipt.camera', language)}</span>
            </button>
            <button
              type="button"
              onClick={() => performScanAll(images)}
              disabled={images.length === 0}
              className={`flex-[1.4] min-w-0 ${darkPill}`}
            >
              <span className={darkPillIcon}><ScanLine className="w-5 h-5" /></span>
              <span className="truncate">
                {images.length > 1
                  ? t('receipt.scanPages', language).replace('{count}', String(images.length))
                  : t('receipt.scanReceipt', language)}
              </span>
            </button>
          </div>
        </motion.div>
      )}

      {/* ═══════════════════════════ SCANNING ═══════════════════════════ */}
      {isScanning && (
        <div className="flex flex-col gap-4" role="status" aria-live="polite">
          <div className="px-1">
            <h1 className="page-title">{t('receipt.title', language)}</h1>
            <p className="mt-1.5 text-[15px] leading-[1.45] text-muted-foreground">
              {scanPhase === 'resizing' && t('receipt.resizing', language)}
              {scanPhase === 'uploading' && t('receipt.scanning', language)}
              {scanPhase === 'processing' && t('receipt.processing', language)}
            </p>
          </div>
          <ScanFrame>
            {images.length > 0 ? (
              <div className="relative">
                <img src={images[0]} alt="Receipt" className="w-[168px] h-[236px] object-cover rounded-md -rotate-[4deg] shadow-[0_20px_40px_rgba(60,40,60,0.18)]" loading="lazy" />
                {images.length > 1 && (
                  <span className="absolute -top-2 -right-3 px-2.5 py-0.5 bg-[#DCF24A] text-[#1C1C1E] rounded-full text-xs font-semibold">
                    {t('receipt.pagesCount', language).replace('{count}', String(images.length))}
                  </span>
                )}
              </div>
            ) : (
              <PaperReceipt />
            )}
          </ScanFrame>
          <div className="flex items-center justify-center gap-3">
            <Loader2 className="w-5 h-5 text-foreground animate-spin" />
            <div className="flex gap-2">
              {['resizing', 'uploading', 'processing'].map((step, i) => {
                const currentIdx = ['resizing', 'uploading', 'processing'].indexOf(scanPhase);
                return (
                  <span
                    key={step}
                    className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                      i < currentIdx ? 'bg-foreground' : i === currentIdx ? 'bg-[#DCF24A] ring-2 ring-foreground/70 animate-pulse' : 'bg-foreground/15'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════ ERROR / NOT A RECEIPT ═══════════════════════════ */}
      {(scanPhase === 'error' || scanPhase === 'not_receipt') && (
        <div className="flex flex-col gap-4">
          <h1 className="page-title mx-1">{t('receipt.title', language)}</h1>
          <motion.section
            role="alert"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
            className="glass rounded-[32px] px-5 pt-[22px] pb-5 flex flex-col items-center text-center gap-2.5"
          >
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.15, ease: [0.2, 0.8, 0.2, 1] }}
              className="glass-tile w-[72px] h-[72px] rounded-[26px] flex items-center justify-center text-[#9A4A0E] dark:text-warning shadow-[0_10px_22px_rgba(120,70,80,0.12)]"
              style={{ background: 'radial-gradient(circle at 50% 75%, #F7BE8A, transparent 72%), var(--glass-tile)' }}
            >
              <AlertTriangle className="w-[34px] h-[34px]" />
            </motion.span>
            <h2 className="mt-1 text-[22px] leading-[1.2] font-medium tracking-[-0.01em] text-foreground">
              {scanPhase === 'not_receipt' ? t('receipt.notReceipt', language) : t('receipt.error', language)}
            </h2>
            <p className="text-[15px] leading-[1.45] text-muted-foreground">
              {scanPhase === 'not_receipt' ? t('receipt.photoTip', language) : errorMessage}
            </p>
            {images.length > 0 && (
              <div className="flex gap-2 justify-center">
                {images.slice(0, 4).map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setViewerIndex(i)}
                    aria-label={`View page ${i + 1} full screen`}
                    className={`w-12 h-16 rounded-xl overflow-hidden bg-white shadow-[0_8px_18px_rgba(120,70,80,0.14)] ${i % 2 === 0 ? '-rotate-3' : 'rotate-2'}`}
                  >
                    <img src={img} alt={`Page ${i + 1}`} className="w-full h-full object-cover opacity-80" loading="lazy" />
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => { handleReset(); cameraInputRef.current?.click(); }}
              className={`self-stretch mt-2 ${darkPill}`}
            >
              <span className={darkPillIcon}><Camera className="w-5 h-5" /></span>
              {t('receipt.retake', language)}
            </button>
            {scanPhase === 'error' && images.length > 0 && (
              <button type="button" onClick={handleRetry} className={`self-stretch ${glassPill}`}>
                <RefreshCw className="w-[18px] h-[18px]" />
                {t('common.retry', language)}
              </button>
            )}
            {activeLists.length > 0 && (
              <button type="button" onClick={startManualEntry} className={`self-stretch ${glassPill}`}>
                <Plus className="w-[18px] h-[18px]" />
                {t('receipt.addManual', language)}
              </button>
            )}
          </motion.section>
        </div>
      )}

      {/* ═══════════════════════════ REVIEW ITEMS (after scan / re-add) ═══════════════════════════ */}
      {scanPhase === 'done' && scannedItems.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-3">
          {/* Header: back · title · store · date · pages */}
          <div className="flex items-center gap-3">
            <button type="button" onClick={handleReset} aria-label={t('receipt.retake', language)} className={roundGlassBtn}>
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[26px] leading-[1.1] font-light tracking-[-0.02em] text-foreground truncate">
                {t('receipt.title', language)}
              </h1>
              <p className="mt-0.5 text-[13px] text-muted-foreground truncate">
                {[
                  storeName,
                  receiptDate ? formatReceiptDate(receiptDate, true) : '',
                  images.length > 1 ? t('receipt.mergedFrom', language).replace('{count}', String(images.length)) : '',
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>

          {/* Pages + Add page (scans only) */}
          {reviewSource === 'scan' && images.length > 0 && (
            <div className="flex gap-2.5 items-stretch">
              {images.slice(0, 2).map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setViewerIndex(i)}
                  aria-label={`View page ${i + 1} full screen`}
                  className={`relative flex-shrink-0 w-[72px] h-24 rounded-2xl overflow-hidden bg-white shadow-[0_10px_22px_rgba(120,70,80,0.14)] cursor-zoom-in ${i === 0 ? '-rotate-3' : 'rotate-2'}`}
                >
                  <img src={img} alt={`Page ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
                  {i === 1 && images.length > 2 && (
                    <span className="absolute inset-0 bg-[#1C1C1E]/55 text-white text-sm font-semibold flex items-center justify-center">
                      +{images.length - 2}
                    </span>
                  )}
                </button>
              ))}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={atPageLimit}
                className="flex-1 min-w-0 rounded-[20px] border-[1.5px] border-dashed border-foreground/30 bg-[var(--glass-tile)] text-sm font-medium text-foreground flex flex-col items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span className="w-8 h-8 rounded-full bg-[#1C1C1E] text-[#DCF24A] flex items-center justify-center">
                  <Plus className="w-4 h-4" strokeWidth={2.4} />
                </span>
                {atPageLimit ? `Max ${MAX_PAGES} pages` : t('receipt.addPage', language)}
              </button>
            </div>
          )}

          {/* Store + date (editable) */}
          <div className="glass rounded-[20px] grid grid-cols-2 divide-x divide-foreground/[0.08]">
            <div className="px-4 py-2">
              <label htmlFor="receipt-store-name" className="block text-xs font-medium text-muted-foreground">{t('receipt.store', language)}</label>
              <input id="receipt-store-name" value={storeName} onChange={e => setStoreName(e.target.value)} placeholder="Store name"
                className="block w-full h-7 bg-transparent outline-none text-base font-medium text-foreground placeholder:text-muted-foreground" />
            </div>
            <div className="px-4 py-2">
              <label htmlFor="receipt-date" className="block text-xs font-medium text-muted-foreground">{t('receipt.date', language)}</label>
              <input id="receipt-date" type="date" value={receiptDate} onChange={e => setReceiptDate(e.target.value)}
                className="block w-full h-7 bg-transparent outline-none text-base font-medium text-foreground" />
            </div>
          </div>

          {/* Selection count + Select all */}
          <div className="min-h-11 pl-1 flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{selectedCount}/{scannedItems.length}</span>
              {' · '}{t('receipt.itemsFound', language).replace('{count}', String(scannedItems.length))}
            </span>
            <button
              type="button"
              onClick={toggleAll}
              className="flex-shrink-0 h-10 px-3.5 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] text-sm font-medium text-foreground hover:bg-foreground/10 transition-colors"
            >
              {allSelected ? t('receipt.deselectAll', language) : t('receipt.selectAll', language)}
            </button>
          </div>

          {duplicateCount > 0 && (
            <p className="-mt-1 pl-1 text-[13px] text-muted-foreground flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-warning" />
              {t('receipt.duplicateWarning', language).replace('{count}', String(duplicateCount))}
            </p>
          )}

          {/* Items */}
          <ul className="flex flex-col gap-1.5">
            <AnimatePresence initial={false}>
              {scannedItems.map((item, i) => {
                const editing = editingIndex === i;
                const qtyText = `${item.quantity} ${item.unit}`;
                return (
                  <motion.li
                    key={i}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    transition={{ duration: 0.6, delay: Math.min(i, 8) * 0.06, ease: [0.2, 0.8, 0.2, 1] }}
                    className={`rounded-[20px] border border-[var(--glass-border)] transition-colors ${
                      item.selected ? 'bg-[var(--glass)]' : 'bg-[var(--glass)]/50'
                    }`}
                    style={{ backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}
                  >
                    <div className="min-h-[54px] pl-0.5 pr-3.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleItem(i)}
                        role="checkbox"
                        aria-checked={item.selected}
                        aria-label={`Include ${item.name || 'item'}`}
                        className="flex-shrink-0 w-11 h-11 flex items-center justify-center"
                      >
                        <motion.span
                          key={item.selected ? 'on' : 'off'}
                          initial={item.selected && !reduceMotion ? { scale: 0.6 } : false}
                          animate={{ scale: 1 }}
                          transition={{ type: 'spring', stiffness: 520, damping: 14 }}
                          className={`w-6 h-6 rounded-full border-[1.5px] flex items-center justify-center ${
                            item.selected
                              ? 'bg-[#1C1C1E] border-[#1C1C1E] dark:border-[#DCF24A] text-[#DCF24A]'
                              : 'bg-white/60 dark:bg-white/10 border-foreground/35'
                          }`}
                        >
                          {item.selected && <Check className="w-[13px] h-[13px]" strokeWidth={3} />}
                        </motion.span>
                      </button>
                      <span className={item.selected ? '' : 'opacity-50'}>
                        <GlassTile art={artForItem(item.name)} size={38} radius={13} fill={0.79} />
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingIndex(editing ? null : i)}
                        aria-expanded={editing}
                        aria-label={`Edit ${item.name || 'item'}`}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left py-1.5"
                      >
                        <span className="flex-1 min-w-0 flex flex-col">
                          <span className={`text-[15px] font-medium truncate ${item.selected ? 'text-foreground' : 'text-muted-foreground'}`}>
                            {item.name || 'Item name'}
                          </span>
                          <span className="text-xs text-muted-foreground truncate">
                            {item.local_name ? `${item.local_name} · ${qtyText}` : qtyText}
                          </span>
                        </span>
                        {item.isDuplicate && (
                          <span className="flex-shrink-0 h-[22px] px-2 rounded-full bg-[#F7D9B8] text-[#6A3A0C] text-[11px] font-semibold flex items-center">
                            {t('receipt.duplicate', language)}
                          </span>
                        )}
                        {item.lowConfidence && (
                          <span className="flex-shrink-0 h-[22px] px-2 rounded-full bg-[#F2B6C6] text-[#1C1C1E] text-[11px] font-semibold flex items-center gap-0.5">
                            <AlertCircle className="w-2.5 h-2.5" />
                            {t('receipt.review', language)}
                          </span>
                        )}
                        <span className={`flex-shrink-0 text-sm font-medium ${item.selected ? 'text-foreground' : 'text-muted-foreground'}`}>
                          {fmtMoney(item.price || 0)}
                        </span>
                      </button>
                    </div>

                    {/* Inline editor (tap a row to open) */}
                    {editing && (
                      <div className="px-3.5 pb-3 pt-1 border-t border-foreground/[0.08] flex flex-col gap-2">
                        <input value={item.name} onChange={e => updateScannedItem(i, 'name', e.target.value)}
                          placeholder="Item name" aria-label="Item name" autoFocus={!item.name}
                          className="h-11 px-4 rounded-full bg-foreground/[0.06] outline-none text-[15px] font-medium text-foreground focus:ring-2 focus:ring-foreground/30" />
                        <div className="flex items-center gap-2">
                          <input type="number" value={item.quantity}
                            onChange={e => updateScannedItem(i, 'quantity', parseFloat(e.target.value) || 0)}
                            aria-label={`Quantity of ${item.name || 'item'}`}
                            className="w-16 h-11 px-3 rounded-full bg-foreground/[0.06] outline-none text-sm text-foreground" step="0.1" min="0" />
                          <select value={item.unit} onChange={e => updateScannedItem(i, 'unit', e.target.value)}
                            aria-label={`Unit of ${item.name || 'item'}`}
                            className="h-11 px-3 rounded-full bg-foreground/[0.06] outline-none text-sm text-foreground">
                            <option value="pieces">pieces</option>
                            <option value="kg">kg</option>
                            <option value="g">g</option>
                            <option value="liter">liter</option>
                            <option value="ml">ml</option>
                            <option value="pack">pack</option>
                            <option value="dozen">dozen</option>
                            <option value="bundle">bundle</option>
                          </select>
                          <div className="flex-1 min-w-0 h-11 pl-3 pr-1 rounded-full bg-foreground/[0.06] flex items-center gap-1">
                            <span className="text-sm text-muted-foreground">{currencySymbol}</span>
                            <input type="number" value={item.price}
                              onChange={e => updateScannedItem(i, 'price', parseFloat(e.target.value) || 0)}
                              aria-label={`Total price of ${item.name || 'item'}`}
                              title="Line total for the whole quantity"
                              className="flex-1 min-w-0 bg-transparent outline-none text-sm font-medium text-right pr-2 text-foreground"
                              step="0.01" min="0" />
                          </div>
                          <button type="button" onClick={() => { removeItem(i); setEditingIndex(null); }} aria-label={`Remove ${item.name || 'item'}`}
                            className="flex-shrink-0 w-11 h-11 rounded-full text-destructive flex items-center justify-center hover:bg-destructive/10 transition-colors">
                            <Trash2 className="w-[18px] h-[18px]" />
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>

          <button type="button" onClick={addManualItem} className={glassPill}>
            <Plus className="w-[18px] h-[18px]" />
            {t('receipt.addManual', language)}
          </button>

          {/* Auto-matched to active lists */}
          {matchedItems.length > 0 && (
            <div className="glass rounded-[24px] p-4">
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

          {/* Totals */}
          <div className="glass rounded-[20px] px-4 py-3 flex flex-col gap-1">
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
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{t('receipt.receiptTotal', language)}</span>
                <span className="font-medium text-foreground">{fmtMoney(receiptTotal)}</span>
              </div>
            )}
            <div className={`flex items-center justify-between ${receiptSubtotal != null || receiptTax != null || receiptTotal != null ? 'pt-1.5 mt-0.5 border-t border-foreground/[0.08]' : ''}`}>
              <span className="text-sm text-muted-foreground">{t('receipt.itemsTotal', language)} ({selectedCount})</span>
              <span className="text-[22px] leading-tight font-medium tracking-[-0.01em] text-foreground">{fmtMoney(selectedTotal)}</span>
            </div>
            {receiptTotal != null && Math.abs(receiptTotal - selectedTotal) > 1 && (
              <p className="text-xs text-warning">{t('receipt.totalMismatch', language)}</p>
            )}
          </div>

          {/* Add to list */}
          <div className="glass h-14 rounded-[20px] pl-2 pr-3.5 flex items-center gap-2.5">
            <GlassTile art={artForListIcon(activeLists.find(l => l.id === selectedListId)?.icon)} size={40} radius={14} fill={0.8} />
            <label htmlFor="receipt-target-list" className="flex-shrink-0 text-xs font-medium text-muted-foreground">Add to list</label>
            <select id="receipt-target-list" value={selectedListId} onChange={e => setSelectedListId(e.target.value)}
              className="flex-1 min-w-0 h-11 bg-transparent outline-none text-base font-medium text-foreground">
              {activeLists.map(list => (
                <option key={list.id} value={list.id}>{list.icon} {list.name}</option>
              ))}
            </select>
          </div>

          {/* Budget impact (scans) / reminder note (re-adding from history) */}
          {budgetLine ? (
            <p className="px-1 text-[13px] leading-[1.4] text-muted-foreground">
              {budgetLine.chip && (
                <span className={`h-5 px-2 mr-1.5 rounded-full text-[11px] font-semibold inline-flex items-center align-[1px] ${budgetLine.chip.tone}`}>
                  {budgetLine.chip.text}
                </span>
              )}
              {budgetLine.text}
            </p>
          ) : (
            <p className="px-1 text-[13px] leading-[1.4] text-muted-foreground flex items-start gap-1.5">
              <ShoppingBag className="w-4 h-4 flex-shrink-0 text-foreground" />
              These items will be added to your list to buy again. They won't count as spending until you buy them.
            </p>
          )}

          {/* Confirm */}
          <button
            type="button"
            onClick={handleAddItems}
            disabled={adding || selectedCount === 0}
            className="mt-1 h-[58px] pl-6 pr-[7px] rounded-full bg-[#1C1C1E] text-white text-base font-medium flex items-center justify-between gap-3 shadow-[0_14px_30px_rgba(28,28,30,0.25)] transition-transform active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100"
          >
            <span className="truncate">{t('receipt.confirm', language)} ({selectedCount})</span>
            <span className={darkPillIcon}>
              {adding ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
            </span>
          </button>

          <button type="button" onClick={handleReset}
            className="h-11 text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-2">
            <RotateCcw className="w-3.5 h-3.5" />
            {t('receipt.retake', language)}
          </button>
        </motion.div>
      )}
    </div>
  );
}
