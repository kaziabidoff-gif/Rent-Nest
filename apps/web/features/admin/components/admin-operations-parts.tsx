"use client";

import { ReactNode } from "react";
import "../admin-operations.css";

export function AdminState({
  authLoaded,
  signedIn,
  busy,
  error,
  children,
}: {
  authLoaded: boolean;
  signedIn: boolean;
  busy: boolean;
  error: string;
  children: ReactNode;
}) {
  if (!authLoaded)
    return (
      <p role="status" className="aops-message">
        Checking sign-in…
      </p>
    );
  if (!signedIn)
    return <p className="aops-message">Sign in with an administrator account to continue.</p>;
  return (
    <>
      {error && (
        <p role="alert" className="aops-alert">
          {error}
        </p>
      )}
      {busy && !children ? <p role="status">Loading admin data…</p> : children}
    </>
  );
}

export function AdminPanel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="aops-panel">
      <div className="aops-panel-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Empty({ children = "No records found." }: { children?: string }) {
  return <p className="aops-empty">{children}</p>;
}
export function money(amount: string | number, currency = "BDT") {
  return `${currency} ${Number(amount).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;
}
export function date(value: string | Date) {
  return new Date(value).toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" });
}
export function Status({ children }: { children: string }) {
  return <span className="aops-status">{children.replaceAll("_", " ").toLowerCase()}</span>;
}
