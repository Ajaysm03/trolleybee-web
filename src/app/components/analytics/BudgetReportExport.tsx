import React, { useRef, useState, useCallback } from 'react';
import { Download, Share2, X, Loader2 } from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import { motion, AnimatePresence } from 'motion/react';
import { t } from '../../lib/i18n';
import { toast } from 'sonner';
import type { SupportedLanguage } from '../../lib/types';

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
  const reportRef = useRef<HTMLDivElement>(null);

  const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 0 });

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

  const generateImage = useCallback(async (): Promise<Blob | null> => {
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
      toast.error('Failed to generate report');
      return null;
    } finally {
      setGenerating(false);
    }
  }, []);

  const handleDownload = async () => {
    const blob = await generateImage();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TrolleyBee_Budget_Report_${now.toISOString().substring(0, 10)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Report downloaded');
  };

  const handleShare = async () => {
    const blob = await generateImage();
    if (!blob) return;
    const file = new File([blob], `TrolleyBee_Budget_Report.png`, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: `${familyName} - ${t('budget.report_title', language)}`,
          text: `Budget Report: ${dateStr}`,
          files: [file],
        });
      } catch (err: any) {
        if (err.name !== 'AbortError') toast.error('Share failed');
      }
    } else {
      // Fallback: download
      handleDownload();
    }
  };

  return (
    <>
      <button
        onClick={() => setShowModal(true)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors"
      >
        <Share2 className="w-3.5 h-3.5" />
        {t('budget.export_report', language)}
      </button>

      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-card rounded-2xl shadow-2xl border border-border max-w-md w-full max-h-[85vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-card z-10 rounded-t-2xl">
                <h3 className="font-bold text-foreground">
                  {t('budget.export_report', language)}
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                >
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>

              {/* Report Preview (this is what gets captured) */}
              <div className="p-4">
                <div
                  ref={reportRef}
                  className="bg-white rounded-xl overflow-hidden"
                  style={lightThemeVars}
                >
                  {/* Report Header */}
                  <div
                    className="px-6 pt-6 pb-4"
                    style={{
                      background: 'linear-gradient(135deg, #f59e0b 0%, #f97316 100%)',
                      color: 'white',
                    }}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">🐝</span>
                        <span className="text-lg font-bold">TrolleyBee</span>
                      </div>
                      <span className="text-xs opacity-80">{dateStr}</span>
                    </div>
                    <h2 className="text-xl font-bold">{t('budget.report_title', language)}</h2>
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
                          color: overallPercentage > 100 ? '#ef4444' : overallPercentage > 80 ? '#f59e0b' : '#22c55e',
                        }}
                      >
                        {overallPercentage}%
                      </span>
                    </div>
                    <div style={{ height: '10px', background: '#f1f5f9', borderRadius: '8px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.min(overallPercentage, 100)}%`,
                          height: '100%',
                          borderRadius: '8px',
                          background: overallPercentage > 100 ? '#ef4444' : overallPercentage > 80 ? '#f59e0b' : '#22c55e',
                        }}
                      />
                    </div>
                    <div className="flex justify-between mt-2" style={{ fontSize: '12px', color: '#999' }}>
                      <span>{'\u20B9'} {fmt(totalSpent)} spent</span>
                      <span>of {'\u20B9'} {fmt(totalBudget)}</span>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-3 mt-4">
                      <div className="text-center p-3 rounded-lg" style={{ background: '#f8fafc' }}>
                        <p style={{ fontSize: '11px', color: '#999' }}>{t('analytics.spent', language)}</p>
                        <p style={{ fontSize: '14px', fontWeight: 700, color: '#111' }}>{'\u20B9'} {fmt(totalSpent)}</p>
                      </div>
                      <div className="text-center p-3 rounded-lg" style={{ background: '#f8fafc' }}>
                        <p style={{ fontSize: '11px', color: '#999' }}>{t('analytics.remaining', language)}</p>
                        <p style={{ fontSize: '14px', fontWeight: 700, color: totalSavings > 0 ? '#22c55e' : '#ef4444' }}>
                          {'\u20B9'} {fmt(Math.abs(totalBudget - totalSpent))}
                        </p>
                      </div>
                      <div className="text-center p-3 rounded-lg" style={{ background: '#f8fafc' }}>
                        <p style={{ fontSize: '11px', color: '#999' }}>{t('analytics.savings', language)}</p>
                        <p style={{ fontSize: '14px', fontWeight: 700, color: '#22c55e' }}>{'\u20B9'} {fmt(totalSavings)}</p>
                      </div>
                    </div>

                    {/* Family Monthly Budget (if set) */}
                    {familyMonthlyBudget && familyMonthlyBudget > 0 && (
                      <div className="mt-4 p-3 rounded-lg" style={{ background: '#fef3c7', border: '1px solid #fde68a' }}>
                        <div className="flex justify-between items-center">
                          <span style={{ fontSize: '12px', fontWeight: 600, color: '#92400e' }}>
                            {t('budget.family_goal', language)}
                          </span>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#92400e' }}>
                            {'\u20B9'} {fmt(thisMonthSpent || 0)} / {'\u20B9'} {fmt(familyMonthlyBudget)}
                          </span>
                        </div>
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
                                    color: list.isOver ? '#ef4444' : list.percentage >= 80 ? '#f59e0b' : '#22c55e',
                                  }}
                                >
                                  {list.percentage}%
                                </span>
                              </div>
                              <div style={{ height: '6px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                                <div
                                  style={{
                                    width: `${Math.min(list.percentage, 100)}%`,
                                    height: '100%',
                                    borderRadius: '4px',
                                    background: list.isOver ? '#ef4444' : list.percentage >= 80 ? '#f59e0b' : '#22c55e',
                                  }}
                                />
                              </div>
                              <div className="flex justify-between" style={{ fontSize: '10px', color: '#999', marginTop: '2px' }}>
                                <span>{'\u20B9'} {fmt(list.spent)}</span>
                                <span>{'\u20B9'} {fmt(list.budget)}</span>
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
              <div className="p-4 border-t border-border flex gap-3">
                <button
                  onClick={handleDownload}
                  disabled={generating}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary-hover disabled:opacity-60 transition-all"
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
                  disabled={generating}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-muted text-foreground font-semibold text-sm hover:bg-muted/80 disabled:opacity-60 transition-all"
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