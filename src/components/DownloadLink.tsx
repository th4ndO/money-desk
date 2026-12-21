"use client";

import { useState } from "react";
import { useToast } from "./Toast";

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as { standalone?: boolean }).standalone);

/**
 * A download that works inside the installed app too. On a Home Screen app the
 * iPhone opens a plain link as a full-screen file with no way back, so there
 * the file goes to the share sheet instead (Save to Files, AirDrop, …), which
 * closes back to Money Desk. In a normal browser it's an ordinary download.
 */
export function DownloadLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // A file made but not yet shared: Safari wanted a fresh tap to open the share sheet.
  const [ready, setReady] = useState<File | null>(null);

  async function share(file: File) {
    try {
      await navigator.share({ files: [file], title: file.name });
      setReady(null);
    } catch (err) {
      const name = (err as Error).name;
      // Closing the share sheet without choosing is fine.
      if (name === "AbortError") return setReady(null);
      if (name === "NotAllowedError") return setReady(file);
      throw err;
    }
  }

  async function onClick(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(href, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "money-desk-export";
      const blob = await res.blob();
      const type = (blob.type || "application/octet-stream").split(";")[0];
      const file = new File([blob], name, { type });
      if (isStandalone() && navigator.canShare?.({ files: [file] })) return await share(file);
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      toast({ ok: false, message: "Couldn't make the file. Check your signal and try again.", at: Date.now() });
    } finally {
      setBusy(false);
    }
  }

  if (ready) {
    return (
      <button type="button" className={className} onClick={() => void share(ready).catch(() => setReady(null))}>
        Save file
      </button>
    );
  }

  return (
    <a href={href} download onClick={onClick} aria-busy={busy || undefined} className={className}>
      {busy ? "Preparing…" : children}
    </a>
  );
}
