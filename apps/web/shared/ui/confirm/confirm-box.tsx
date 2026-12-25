"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import "./confirm-box.css";

export type ConfirmOptions = {
  title: string;
  message?: string;
  /** A reason or note somebody wrote, shown inside the box before the decision. */
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

export type AskOptions = ConfirmOptions & {
  /** The name of the text box. */
  label: string;
  required?: boolean;
  maxLength?: number;
};

type Options = ConfirmOptions & Partial<AskOptions>;
/** The typed text, or an empty string for a plain question, or null when the person backed out. */
type Open = (options: Options) => Promise<string | null>;
type Pending = Options & { resolve: (answer: string | null) => void };

const ConfirmContext = createContext<Open | null>(null);

/** Our own confirm box, used in place of the browser's pop-ups. */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const open = useCallback<Open>(
    (options) => new Promise((resolve) => setPending({ ...options, resolve })),
    [],
  );

  function close(answer: string | null) {
    pending?.resolve(answer);
    setPending(null);
  }

  return (
    <ConfirmContext.Provider value={open}>
      {children}
      {pending && <ConfirmBox options={pending} onClose={close} />}
    </ConfirmContext.Provider>
  );
}

function ConfirmBox({
  options,
  onClose,
}: {
  options: Options;
  onClose: (answer: string | null) => void;
}) {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    onClose(text.trim());
  }

  return (
    <dialog
      ref={dialog}
      className="confirm-box"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose(null);
      }}
    >
      <form onSubmit={submit}>
        <h2 id="confirm-title">{options.title}</h2>
        {options.message && <p>{options.message}</p>}
        {options.detail && <blockquote>{options.detail}</blockquote>}
        {options.label && (
          <label>
            {options.label}
            <textarea
              rows={3}
              value={text}
              required={options.required}
              maxLength={options.maxLength ?? 500}
              onChange={(event) => setText(event.target.value)}
              autoFocus
            />
          </label>
        )}
        <div className="confirm-actions">
          <button
            type="submit"
            className={`button${options.danger ? " confirm-danger" : ""}`}
            disabled={options.required && !text.trim()}
          >
            {options.confirmLabel ?? t("dialog.confirm")}
          </button>
          <button
            type="button"
            className="button secondary"
            onClick={() => onClose(null)}
            autoFocus={!options.label}
          >
            {options.cancelLabel ?? t("dialog.back")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function useOpen() {
  const open = useContext(ConfirmContext);
  if (!open) throw new Error("The confirm box needs ConfirmProvider around it.");
  return open;
}

/** A yes or no question. */
export function useConfirm() {
  const open = useOpen();
  return useCallback(async (options: ConfirmOptions) => (await open(options)) !== null, [open]);
}

/** A question answered in words. Null means the person backed out. */
export function useAsk() {
  const open = useOpen();
  return useCallback((options: AskOptions) => open(options), [open]);
}
