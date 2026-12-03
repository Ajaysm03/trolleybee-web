import React, { useRef, useState, useCallback, useEffect } from 'react';
import { Download, Share2, X, Loader2 } from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import { motion, AnimatePresence } from 'motion/react';
import { t } from '../../lib/i18n';
import { toast } from 'sonner';
import type { SupportedLanguage } from '../../lib/types';
import { useCurrency } from '../../lib/currencyContext';
import { localDateKey } from './budgetMath';

/** iPhone/iPad Safari: navigator.share() only works if called right inside the tap. */
function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1);
}

interface BudgetListBreakdown {
  id: string;
  name: string;
  icon: string;
  budget: number;
  spent: number;
  remaining: number;
  percentage: number;
  isOver: boolean;
}

interface BudgetReportExportProps {
  language: SupportedLanguage;
  familyName: string;
  totalBudget: number;
  totalSpent: number;
  overallPercentage: number;
  overBudgetCount: number;
  totalSavings: number;
  listBreakdowns: BudgetListBreakdown[];
  familyMonthlyBudget?: number | null;
  thisMonthSpent?: number;
}

export function BudgetReportExport({
  language,
  familyName,
  totalBudget,
  totalSpent,
  overallPercentage,
  overBudgetCount,
  totalSavings,
  listBreakdowns,
  familyMonthlyBudget,
  thisMonthSpent,
}: BudgetReportExportProps) {
  const [showModal, setShowModal] = useState(false);
  const [generating, setGenerating] = useState(false);
  // Image made in advance when the modal opens, so Share can run instantly
  const [preparedBlob, setPreparedBlob] = useState<Blob | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const { currency } = useCurrency();

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);

  const isOverall = totalSpent > totalBudget;
  const hasFamilyGoal = familyMonthlyBudget != null && familyMonthlyBudget > 0;
  const familySpent = thisMonthSpent || 0;
  const familyOver = hasFamilyGoal && familySpent > familyMonthlyBudget!;

  // Force light-theme CSS variables on the captured report div so html2canvas
  // renders correctly regardless of the app's current dark/light theme.
  const lightThemeVars: React.CSSProperties = {
    color: '#111',
    colorScheme: 'light',
    // Override any inherited CSS custom properties from dark mode
    ['--background' as any]: '#EDF0E7',
    ['--foreground' as any]: '#1E1E1E',
    ['--card' as any]: '#F7F8F4',
    ['--card-foreground' as any]: '#1E1E1E',
    ['--border' as any]: 'rgba(0, 0, 0, 0.1)',
    ['--muted' as any]: '#DDE1D5',
    ['--muted-foreground' as any]: '#6B6B7B',
  };

  const now = new Date();
  const dateStr = now.toLocaleDateString('en', { month: 'long', year: 'numeric', day: 'numeric' });

  const generateImage = useCallback(async (quiet = false): Promise<Blob | null> => {
    if (!reportRef.current) return null;
    setGenerating(true);
    try {
      const canvas = await html2canvas(reportRef.current, {
        backgroundColor: '#ffffff',
        scale: 2,
        useCORS: true,
        logging: false,
      });
      return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
      });
    } catch (err) {
      console.error('Report generation error:', err);
      if (!quiet) toast.error('Failed to generate report');
      return null;
    } finally {
      setGenerating(false);
    }
  }, []);

  // Prepare the image as soon as the modal is open (after its open animation),
  // and again if the numbers change while it's open.
  useEffect(() => {
    if (!showModal) { setPreparedBlob(null); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const blob = await generateImage(true);
      if (!cancelled) setPreparedBlob(blob);
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [showModal, generateImage, totalBudget, totalSpent, familyMonthlyBudget, thisMonthSpent, listBreakdowns, currency]);

  const downloadBlob = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TrolleyBee_Budget_Report_${localDateKey()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('Report downloaded');
  };

  const handleDownload = async () => {
    const blob = preparedBlob ?? await generateImage();
    if (!blob) return;
    downloadBlob(blob);
  };

  const shareBlob = (blob: Blob) => {
    const file = new File([blob], `TrolleyBee_Budget_Report.png`, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      // Called synchronously from the click when the image is prepared,
      // which iOS Safari requires.
      navigator.share({
        title: `${familyName} - ${t('budget.report_title', language)}`,
        text: `Budget Report: ${dateStr}`,
        files: [file],
      }).catch((err: any) => {
        if (err?.name !== 'AbortError') {
          toast.error('Share failed — downloading instead');
          downloadBlob(blob);
        }
      });
    } else {
      // Fallback: download
      downloadBlob(blob);
    }
  };

  const handleShare = async () => {
    if (preparedBlob) {
      shareBlob(preparedBlob);
      return;
    }
    if (isIOS()) {
      // Generating now would lose the tap; ask the user to tap again in a moment.
      toast.info('Preparing the report — tap Share again in a moment');
      const blob = await generateImage();
      if (blob) setPreparedBlob(blob);
      return;
    }
    const blob = await generateImage();
    if (blob) shareBlob(blob);
  };

  return (
    <>
      <button
        onClick={() => setShowModal(true)}
        className="flex-shrink-0 h-10 px-3.5 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] text-foreground text-[13px] font-medium flex items-center gap-1.5 hover:bg-foreground/10 transition-colors"
      >
        <Share2 className="w-4 h-4" />
        {t('budget.export_report', language)}
      </button>

      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm px-4"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="glass-strong rounded-[28px] shadow-2xl max-w-md w-full max-h-[85dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-[var(--glass-border)] sticky top-0 bg-[var(--glass-solid)] z-10 rounded-t-[28px]">
                <h3 className="font-display text-xl text-foreground">
                  {t('budget.export_report', language)}
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-full hover:bg-foreground/10 transition-colors"
                >
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>

              {/* Report Preview (this is what gets captured) */}
              <div className="p-4">
                <div
                  ref={reportRef}
                  className="bg-white rounded-[20px] overflow-hidden"
                  style={lightThemeVars}
                >
                  {/* Report Header */}
                  <div
                    className="px-6 pt-6 pb-4"
                    style={{
                      background: '#1C1C1E',
                      color: '#ffffff',
                    }}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">🐝</span>
                        <span className="text-lg font-bold" style={{ color: '#DCF24A' }}>TrolleyBee</span>
                      </div>
                      <span className="text-xs opacity-80">{dateStr}</span>
                    </div>
                    <h2 className="font-display text-2xl">{t('budget.report_title', language)}</h2>
                    <p className="text-sm opacity-90">{familyName}</p>
                  </div>

                  {/* Overall Summary */}
                  <div className="px-6 py-4">
                    <div className="flex items-center justify-between mb-3">
                      <span style={{ fontSize: '13px', color: '#666' }}>
                        {t('analytics.budget_used', language)}
                      </span>
                      <span
                        style={{
                          fontSize: '14px',
                          fontWeight: 700,
                          color: overallPercentage > 100 ? '#ef4444' : overallPercentage > 80 ? '#B45A00' : '#3F7D1E',
                        }}
                      >
                        {overallPercentage}%
                      </span>
                    </div>
                    <div style={{ height: '10px', background: '#EFEAE6', borderRadius: '999px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.min(overallPercentage, 100)}%`,
                          height: '100%',
                          borderRadius: '999px',
                          background: overallPercentage > 100 ? '#ef4444' : overallPercentage > 80 ? '#B45A00' : '#DCF24A',
                        }}
                      />
                    </div>
                    <div className="flex justify-between mt-2" style={{ fontSize: '12px', color: '#999' }}>
                      <span>{fmt(totalSpent)} spent</span>
                      <span>of {fmt(totalBudget)}</span>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-3 mt-4">
                      <div className="text-center p-3 rounded-2xl" style={{ background: '#F6F1EE' }}>
                        <p style={{ fontSize: '11px', color: '#999' }}>{t('analytics.spent', language)}</p>
                        <p style={{ fontSize: '14px', fontWeight: 700, color: isOverall ? '#ef4444' : '#111' }}>{fmt(totalSpent)}</p>
                      </div>
                      <div className="text-center p-3 rounded-2xl" style={{ background: '#F6F1EE' }}>
                        <p style={{ fontSize: '11px', color: '#999' }}>{isOverall ? 'Over budget' : t('analytics.remaining', language)}</p>
                        <p style={{ fontSize: '14px', fontWeight: 700, color: isOverall ? '#ef4444' : '#3F7D1E' }}>
                          {isOverall ? `Over by ${fmt(totalSpent - totalBudget)}` : fmt(totalBudget - totalSpent)}
                        </p>
                      </div>
                      <div className="text-center p-3 rounded-2xl" style={{ background: '#F6F1EE' }}>
                        <p style={{ fontSize: '11px', color: '#999' }}>{t('analytics.savings', language)}</p>
                        <p style={{ fontSize: '14px', fontWeight: 700, color: '#3F7D1E' }}>{fmt(totalSavings)}</p>
                      </div>
                    </div>

                    {/* Family Monthly Budget (if set) */}
                    {hasFamilyGoal && (
                      <div
                        className="mt-4 p-3 rounded-lg"
                        style={familyOver
                          ? { background: '#fee2e2', border: '1px solid #fecaca' }
                          : { background: '#fef3c7', border: '1px solid #fde68a' }}
                      >
                        <div className="flex justify-between items-center">
                          <span style={{ fontSize: '12px', fontWeight: 600, color: familyOver ? '#991b1b' : '#92400e' }}>
                            {t('budget.family_goal', language)}
                          </span>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: familyOver ? '#dc2626' : '#92400e' }}>
                            {fmt(familySpent)} / {fmt(familyMonthlyBudget!)}
                          </span>
                        </div>
                        {familyOver && (
                          <p style={{ fontSize: '11px', fontWeight: 700, color: '#dc2626', marginTop: '4px', textAlign: 'right' }}>
                            Over by {fmt(familySpent - familyMonthlyBudget!)}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Per-List Breakdown */}
                    {listBreakdowns.length > 0 && (
                      <div className="mt-4">
                        <h4 style={{ fontSize: '13px', fontWeight: 600, color: '#333', marginBottom: '8px' }}>
                          {t('analytics.budget_utilization', language)}
                        </h4>
                        <div className="space-y-3">
                          {listBreakdowns.map((list) => (
                            <div key={list.id}>
                              <div className="flex justify-between items-center mb-1">
                                <span style={{ fontSize: '12px', color: '#333' }}>
                                  {list.icon} {list.name}
                                </span>
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    color: list.isOver ? '#ef4444' : list.percentage >= 80 ? '#B45A00' : '#3F7D1E',
                                  }}
                                >
                                  {list.percentage}%
                                </span>
                              </div>
                              <div style={{ height: '6px', background: '#EFEAE6', borderRadius: '4px', overflow: 'hidden' }}>
                                <div
                                  style={{
                                    width: `${Math.min(list.percentage, 100)}%`,
                                    height: '100%',
                                    borderRadius: '4px',
                                    background: list.isOver ? '#ef4444' : list.percentage >= 80 ? '#B45A00' : '#DCF24A',
                                  }}
                                />
                              </div>
                              <div className="flex justify-between" style={{ fontSize: '10px', color: '#999', marginTop: '2px' }}>
                                <span style={{ color: list.isOver ? '#ef4444' : undefined }}>
                                  {fmt(list.spent)}{list.isOver ? ` (over by ${fmt(list.spent - list.budget)})` : ''}
                                </span>
                                <span>{fmt(list.budget)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Footer */}
                    <div className="mt-4 pt-3 flex items-center justify-center gap-1" style={{ borderTop: '1px solid #e2e8f0' }}>
                      <span className="text-xl">🐝</span>
                      <span style={{ fontSize: '10px', color: '#999' }}>Generated by TrolleyBee</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="p-4 border-t border-[var(--glass-border)] flex gap-3">
                <button
                  onClick={handleDownload}
                  disabled={generating}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-full bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-60 transition-all"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  {generating ? t('budget.generating', language) : t('budget.download_image', language)}
                </button>
                <button
                  onClick={handleShare}
                  disabled={generating && !preparedBlob}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-full glass-tile bg-[var(--glass-tile)] text-foreground font-semibold text-sm hover:bg-foreground/10 disabled:opacity-60 transition-all"
                >
                  <Share2 className="w-4 h-4" />
                  {t('budget.share_report', language)}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}