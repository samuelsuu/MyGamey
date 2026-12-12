"use client";

import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/utils/cn";

export function joinUrlFor(pin: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return `${origin}/join?pin=${pin}`;
}

export function QRCodeDisplay({ pin, size = 180, className }: { pin: string; size?: number; className?: string }) {
  const url = joinUrlFor(pin);
  return (
    <figure className={cn("inline-flex flex-col items-center gap-2 rounded-3xl border-2 border-ink bg-white p-4 text-ink", className)}>
      <QRCodeSVG value={url} size={size} level="M" marginSize={0} fgColor="#17122B" title={`Scan to join game ${pin}`} />
      <figcaption className="text-xs font-semibold text-muted">Scan to join</figcaption>
    </figure>
  );
}
