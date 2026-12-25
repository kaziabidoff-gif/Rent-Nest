"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

export type ConfirmOptions = {
  title: string;
  message?: string;
  /** A reason or note the admin wrote, shown inside the dialog before they confirm. */ detail?: string;
  confirmLabel?: string;
  danger?: boolean;
};
type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

/** Brand confirm dialog for admin actions (replaces the browser's window.confirm; audit AD6). */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  useEffect(() => {
    const element = dialog.current;
    if (pending && element && !element.open) element.showModal();
  }, [pending]);

  function close(ok: boolean) {
    pending?.resolve(ok);
    dialog.current?.close();
    setPending(null);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <dialog
          ref={dialog}
          className="admin-dialog"
          aria-labelledby="confirm-title"
          onCancel={(event) => {
            event.preventDefault();
            close(false);
          }}
        >
          <h2 id="confirm-title">{pending.title}</h2>
          {pending.message && <p>{pending.message}</p>}
          {pending.detail && <blockquote>{pending.detail}</blockquote>}
          <div className="admin-actions">
            <button
              type="button"
              className={`button${pending.danger ? " admin-danger" : ""}`}
              onClick={() => close(true)}
            >
              {pending.confirmLabel ?? "Confirm"}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => close(false)}
              autoFocus
            >
              Cancel
            </button>
          </div>
        </dialog>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used inside ConfirmProvider.");
  return confirm;
}
