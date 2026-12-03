import React, { useState, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Drawer } from 'vaul';
import { X, Download, Copy, Check, Link2, Share, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { GlassArt } from '../glass/GlassArt';

interface InviteQRCodeProps {
  inviteCode: string;
  familyName: string;
}

interface InviteSheetProps extends InviteQRCodeProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Invite bottom sheet (GlassInvite design): family name, QR code with the
 * TrolleyBee mark, the invite code with a copy button, Copy link / Share,
 * and Save Image.
 */
export function InviteSheet({ inviteCode, familyName, open, onOpenChange }: InviteSheetProps) {
  const { language } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);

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

  const handleCopyCode = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCodeCopied(true);
      toast.success(t('family.copied', language));
      setTimeout(() => setCodeCopied(false), 2000);
    } catch {
      toast.error('Failed to copy');
    }
  }, [inviteCode, language]);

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
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[rgba(60,40,48,0.16)] dark:bg-black/40" />
        <Drawer.Content
          className="fixed bottom-0 left-0 right-0 top-16 z-50 outline-none sm:top-auto sm:max-w-lg sm:mx-auto"
          aria-describedby="invite-sheet-note"
        >
          <div
            className="h-full overflow-y-auto rounded-t-[36px] border border-[var(--glass-border)] pt-2.5 px-5 pb-[max(2.125rem,calc(env(safe-area-inset-bottom)+1rem))] flex flex-col gap-4"
            style={{
              background: 'var(--glass-strong)',
              backdropFilter: 'blur(40px) saturate(1.3)',
              WebkitBackdropFilter: 'blur(40px) saturate(1.3)',
              boxShadow: '0 -20px 60px rgba(120,70,80,0.14)',
            }}
          >
            <div aria-hidden="true" className="self-center w-11 h-[5px] rounded-full bg-foreground/20" />

            {/* Title */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="section-label">{t('family.invite', language)}</span>
                <Drawer.Title className="m-0 font-display text-[30px] leading-tight text-foreground break-words">
                  {familyName}
                </Drawer.Title>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close"
                className="shrink-0 w-11 h-11 rounded-full glass-tile bg-[var(--glass-tile)] text-foreground flex items-center justify-center"
              >
                <X className="w-[18px] h-[18px]" strokeWidth={2.2} />
              </button>
            </div>

            {/* QR code with the TrolleyBee mark in the middle */}
            <div
              className="self-center relative p-[18px] rounded-[32px] bg-white border border-white shadow-[0_20px_44px_rgba(120,70,80,0.14)]"
              style={{ animation: 'os-pop 600ms 200ms cubic-bezier(.2,.8,.2,1) both' }}
            >
              <QRCodeSVG
                id="invite-qr-code"
                value={inviteUrl}
                size={210}
                // High error correction so the logo in the middle never stops it scanning
                level="H"
                includeMargin={false}
                bgColor="#ffffff"
                fgColor="#1C1C1E"
                role="img"
                aria-label={t('family.scan_to_join', language)}
              />
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-1/2 w-14 h-14 -ml-7 -mt-7 rounded-[18px] bg-white flex items-center justify-center"
                style={{ boxShadow: '0 0 0 4px #FFFFFF' }}
              >
                <GlassArt art="trolley" size={44} />
              </span>
            </div>

            {/* Invite code */}
            <div className="py-3.5 px-[18px] rounded-[26px] bg-[var(--glass-tile)] border border-[var(--glass-border)] flex items-center justify-between gap-3 flex-wrap">
              <div className="flex flex-col gap-0.5">
                <span className="section-label">{t('family.invite_code', language)}</span>
                <span className="text-[28px] font-medium tracking-[0.18em] tabular-nums text-foreground">{inviteCode}</span>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="h-11 px-4 rounded-full bg-[#DCF24A] text-[#1C1C1E] text-sm font-semibold flex items-center gap-1.5"
              >
                {codeCopied ? <Check className="w-4 h-4" strokeWidth={2.2} /> : <Copy className="w-4 h-4" strokeWidth={2.2} />}
                {codeCopied ? t('family.copied', language) : t('family.copy_code', language)}
              </button>
            </div>

            {/* Copy link + Share */}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="flex-1 min-w-0 h-14 rounded-full glass-tile bg-[var(--glass-strong)] text-foreground text-[15px] font-medium flex items-center justify-center gap-2"
              >
                {copied ? <Check className="w-[18px] h-[18px] text-success" /> : <Link2 className="w-[18px] h-[18px]" />}
                {copied ? 'Copied!' : 'Copy Link'}
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="flex-1 min-w-0 h-14 pl-5 pr-1.5 rounded-full bg-[#1C1C1E] text-white text-[15px] font-medium flex items-center justify-between dark:ring-1 dark:ring-white/10"
              >
                Share
                <span className="w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                  <Share className="w-[18px] h-[18px]" strokeWidth={2.2} />
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownload}
              className="self-center h-11 px-4 rounded-full text-sm font-medium text-foreground flex items-center gap-2 hover:bg-[var(--glass-tile)] transition-colors"
            >
              <Download className="w-4 h-4" />
              Save Image
            </button>

            <p id="invite-sheet-note" role="status" className="m-0 px-2 text-[13px] leading-[1.45] text-muted-foreground text-center">
              Scan with a phone camera to join {familyName}
            </p>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** Small QR button that opens the invite sheet (kept for other screens). */
export function InviteQRButton({ inviteCode, familyName }: InviteQRCodeProps) {
  const [showModal, setShowModal] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setShowModal(true)}
        className="w-11 h-11 flex items-center justify-center rounded-full glass-tile bg-[var(--glass-tile)] hover:bg-[var(--glass-strong)] text-foreground transition-colors flex-shrink-0"
        title="Show QR Code"
        aria-label="Show invite QR code"
      >
        <QrCode className="w-5 h-5" />
      </button>
      <InviteSheet inviteCode={inviteCode} familyName={familyName} open={showModal} onOpenChange={setShowModal} />
    </>
  );
}
