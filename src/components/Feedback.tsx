"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check } from "lucide-react";

/* ---------- Toasts ---------- */

type Toast = { id: number; text: string; kind: "ok" | "error" };
type ToastFn = (text: string, kind?: "ok" | "error") => void;

/* ---------- Confirm dialog ---------- */

type ConfirmOpts = {
  title: string;
  body?: string;
  confirmLabel?: string;
  danger?: boolean;
};
type ConfirmFn = (opts: ConfirmOpts) => Promise<boolean>;

const FeedbackCtx = createContext<{ toast: ToastFn; confirm: ConfirmFn } | null>(null);

export function useFeedback() {
  const ctx = useContext(FeedbackCtx);
  if (!ctx) throw new Error("useFeedback must be used inside <FeedbackProvider>");
  return ctx;
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<ConfirmOpts | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const seq = useRef(0);

  const toast = useCallback<ToastFn>((text, kind = "ok") => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3200);
  }, []);

  const confirm = useCallback<ConfirmFn>((opts) => {
    resolver.current?.(false);
    setDialog(opts);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setDialog(null);
  }, []);

  return (
    <FeedbackCtx.Provider value={{ toast, confirm }}>
      {children}
      {dialog && <ConfirmDialog opts={dialog} onClose={close} />}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === "error" ? "error" : ""}`}>
            {t.kind === "error" ? <AlertTriangle /> : <Check />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </FeedbackCtx.Provider>
  );
}

function ConfirmDialog({ opts, onClose }: { opts: ConfirmOpts; onClose: (v: boolean) => void }) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div className="scrim top" onClick={() => onClose(false)} />
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title">
        <span className="kicker">Confirm</span>
        <h2 id="dlg-title">{opts.title}</h2>
        {opts.body && <p>{opts.body}</p>}
        <div className="actions">
          <button className="btn btn-ghost" onClick={() => onClose(false)}>
            Cancel
          </button>
          <button
            ref={okRef}
            className={opts.danger ? "btn btn-danger" : "btn"}
            onClick={() => onClose(true)}
          >
            {opts.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </div>
    </>
  );
}
