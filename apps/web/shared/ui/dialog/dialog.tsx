"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { SymbolIcon } from "../icons/symbol-icon";
import { IconButton } from "../button/icon-button";
import "./dialog.css";

/** Built on the browser's own dialog, which keeps focus inside and closes on Escape. */
export function Dialog({
  title,
  closeLabel,
  onClose,
  footer,
  children,
  className = "",
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={`dialog ${className}`.trim()}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <IconButton label={closeLabel} onClick={onClose}>
            <SymbolIcon name="close" />
          </IconButton>
        </div>
        {children}
      </div>
      {footer && <div className="dialog-foot">{footer}</div>}
    </dialog>
  );
}
