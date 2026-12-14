"use client";

import { Copy, Download, Mail, MessageCircle, Share2 } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const INVITE_QR_SIZE = 208;

/**
 * F1 share sheet: one invite link, shown as text, share targets and a QR code.
 * Scanning the QR opens the same /i/<code> link: sign up or sign in, onboarding, then straight into the group.
 */
export function InviteShareSheet({
  open,
  onOpenChange,
  url,
  groupName,
  days,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string | null;
  groupName: string;
  days: number;
  children?: ReactNode;
}) {
  const qrRef = useRef<HTMLCanvasElement>(null);
  const text = `Join me in ${groupName} on Hostless: ${url ?? ""}`;

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Press and hold the link to copy it.");
    }
  };

  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ text, url: url ?? undefined });
    } catch {
      // The person closed the share sheet: nothing to do.
    }
  };

  const downloadQr = () => {
    const canvas = qrRef.current;
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${groupName.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-invite-qr.png`;
    a.click();
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="Invite a friend" description={`Anyone with this link or QR code can join for ${days} days.`}>
      <div className="flex flex-col gap-4 pb-2">
        {url && (
          <figure className="flex flex-col items-center gap-2">
            {/* QR codes need a light quiet zone and dark modules to scan reliably, in either theme. */}
            <div className="rounded-2xl bg-white p-3">
              <QRCodeCanvas
                ref={qrRef}
                value={url}
                size={INVITE_QR_SIZE}
                level="M"
                marginSize={1}
                bgColor="#ffffff"
                fgColor="#000000"
                role="img"
                aria-label={`QR code to join ${groupName}`}
              />
            </div>
            <figcaption className="text-center text-sm text-muted-foreground">Scan with a phone camera to join {groupName}.</figcaption>
            <Button variant="outline" size="sm" onClick={downloadQr}>
              <Download className="size-4" aria-hidden /> Save QR image
            </Button>
          </figure>
        )}
        <div className="flex gap-2">
          <Input readOnly value={url ?? ""} aria-label="Invite link" className="tabular" onFocus={(e) => e.currentTarget.select()} />
          <Button variant="outline" onClick={copy}>
            <Copy className="size-4" aria-hidden /> Copy
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2 text-xs">
          <Button asChild variant="secondary" className="h-auto flex-col py-3">
            <a href={`fb-messenger://share?link=${encodeURIComponent(url ?? "")}`}>
              <MessageCircle className="size-5" aria-hidden /> Messenger
            </a>
          </Button>
          <Button asChild variant="secondary" className="h-auto flex-col py-3">
            <a href={`mailto:?subject=${encodeURIComponent(`Join ${groupName}`)}&body=${encodeURIComponent(text)}`}>
              <Mail className="size-5" aria-hidden /> Email
            </a>
          </Button>
          <Button variant="secondary" className="h-auto flex-col py-3" onClick={share}>
            <Share2 className="size-5" aria-hidden /> More
          </Button>
        </div>
        {children}
      </div>
    </BottomSheet>
  );
}
