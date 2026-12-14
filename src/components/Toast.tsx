"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";
import { deleteTransaction } from "@/app/(app)/cycles/actions";
import { type ActionResult, UNREACHABLE } from "@/lib/actions";

type Toast = { id: number; ok: boolean; message: string; undoId?: string };
const ToastContext = createContext<(r: ActionResult) => void>(() => {});

/**
 * One polite live region for every "Saved" / "Couldn't save" message. A
 * just-logged entry gets an Undo button for a few seconds.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [undoing, startUndo] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((r: ActionResult) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), ok: r.ok, message: r.message, undoId: r.ok ? r.undoId : undefined });
    timer.current = setTimeout(() => setToast(null), r.undoId ? 7000 : r.ok ? 2500 : 6000);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const undo = (id: string) =>
    startUndo(async () => {
      const fd = new FormData();
      fd.set("id", id);
      let r: ActionResult;
      try {
        r = await deleteTransaction(null, fd);
      } catch {
        r = { ok: false, message: UNREACHABLE };
      }
      show(r.ok ? { ok: true, message: "Undone" } : r);
    });

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 md:bottom-6" aria-live="polite" role="status">
        {toast && (
          <p key={toast.id} className={`toast pointer-events-auto flex items-center gap-4 ${toast.ok ? "" : "toast-bad"}`}>
            <span>{toast.message}</span>
            {toast.undoId && (
              <button type="button" className="toast-action" disabled={undoing} onClick={() => undo(toast.undoId!)}>
                {undoing ? "Undoing…" : "Undo"}
              </button>
            )}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
