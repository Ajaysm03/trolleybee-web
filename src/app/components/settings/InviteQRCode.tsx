import React, { useState, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, Download, Share2, Copy, Check, QrCode } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';

interface InviteQRCodeProps {
  inviteCode: string;
  familyName: string;
}

export function InviteQRButton({ inviteCode, familyName }: InviteQRCodeProps) {
  const [showModal, setShowModal] = useState(false);
  const [copied, setCopied] = useState(false);

  // Opening this link takes the person through sign-in and then joins the family.
  const inviteUrl = `${window.location.origin}/join?code=${encodeURIComponent(inviteCode)}`;
  const shareText = `Join my family group "${familyName}" on TrolleyBee! Open this link to join: ${inviteUrl} (or enter invite code ${inviteCode})`;

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success('Invite link copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy');
    }
  }, [inviteUrl]);

  const handleShare = useCallback(async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${familyName} on TrolleyBee`,
          text: `Join my family group "${familyName}" on TrolleyBee! Invite code: ${inviteCode}`,
          url: inviteUrl,
        });
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          toast.error('Failed to share');
        }
      }
    } else {
      // Fallback: copy to clipboard
      try {
        await navigator.clipboard.writeText(shareText);
        toast.success('Invite text copied to clipboard!');
      } catch {
        toast.error('Sharing not supported');
      }
    }
  }, [familyName, inviteCode, inviteUrl, shareText]);

  const handleDownload = useCallback(() => {
    const svg = document.getElementById('invite-qr-code');
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();

    img.onload = () => {
      canvas.width = 512;
      canvas.height = 620;

      if (!ctx) return;

      // White background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw QR code centered
      const qrSize = 400;
      const qrX = (canvas.width - qrSize) / 2;
      ctx.drawImage(img, qrX, 40, qrSize, qrSize);

      // Draw text below
      ctx.fillStyle = '#1C1C1E';
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(familyName, canvas.width / 2, 490);

      ctx.font = '600 36px monospace';
      ctx.fillStyle = '#1C1C1E';
      ctx.fillText(inviteCode, canvas.width / 2, 540);

      ctx.font = '16px system-ui, sans-serif';
      ctx.fillStyle = '#888888';
      ctx.fillText('TrolleyBee Invite', canvas.width / 2, 580);

      // Download
      const link = document.createElement('a');
      link.download = `trolleybee-invite-${inviteCode}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.success('QR code downloaded!');
    };

    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  }, [familyName, inviteCode]);

  return (
    <>
      {/* QR Code button */}
      <button
        onClick={() => setShowModal(true)}
        className="w-11 h-11 flex items-center justify-center rounded-full glass-tile bg-[var(--glass-tile)] hover:bg-[var(--glass-strong)] text-foreground transition-colors flex-shrink-0"
        title="Show QR Code"
        aria-label="Show invite QR code"
      >
        <QrCode className="w-5 h-5" />
      </button>

      {/* Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm px-6"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="glass-strong rounded-[28px] p-6 max-w-sm w-full shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="font-display text-2xl text-foreground leading-tight">Invite via QR Code</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Scan with a phone camera to join {familyName}</p>
                </div>
                <button
                  onClick={() => setShowModal(false)}
                  aria-label="Close"
                  className="w-9 h-9 flex items-center justify-center rounded-full glass-tile bg-[var(--glass-tile)] text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* QR Code */}
              <div className="flex justify-center mb-5">
                <div className="bg-white p-4 rounded-[24px] border border-[var(--glass-border)] shadow-[var(--glass-shadow)]">
                  <QRCodeSVG
                    id="invite-qr-code"
                    value={inviteUrl}
                    size={200}
                    level="M"
                    includeMargin={false}
                    bgColor="#ffffff"
                    fgColor="#1C1C1E"
                  />
                </div>
              </div>

              {/* Invite code display */}
              <div className="text-center mb-5">
                <p className="text-xs text-muted-foreground mb-1">Invite Code</p>
                <p className="inline-block text-2xl font-mono font-bold tracking-[0.3em] text-[#1C1C1E] bg-[#DCF24A] rounded-full px-5 py-1.5">
                  {inviteCode}
                </p>
              </div>

              {/* Action buttons */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={handleCopy}
                  className="flex flex-col items-center gap-1.5 py-3 rounded-[20px] glass-tile bg-[var(--glass-tile)] hover:bg-[var(--glass-strong)] text-foreground transition-colors"
                >
                  {copied ? (
                    <Check className="w-5 h-5 text-success" />
                  ) : (
                    <Copy className="w-5 h-5 text-muted-foreground" />
                  )}
                  <span className="text-[10px] font-medium">
                    {copied ? 'Copied!' : 'Copy Link'}
                  </span>
                </button>

                <button
                  onClick={handleShare}
                  className="flex flex-col items-center gap-1.5 py-3 rounded-[20px] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors"
                >
                  <Share2 className="w-5 h-5" />
                  <span className="text-[10px] font-medium">Share</span>
                </button>

                <button
                  onClick={handleDownload}
                  className="flex flex-col items-center gap-1.5 py-3 rounded-[20px] glass-tile bg-[var(--glass-tile)] hover:bg-[var(--glass-strong)] text-foreground transition-colors"
                >
                  <Download className="w-5 h-5 text-muted-foreground" />
                  <span className="text-[10px] font-medium">Save Image</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
