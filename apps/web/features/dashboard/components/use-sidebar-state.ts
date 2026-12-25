"use client";

import { useSyncExternalStore } from "react";

const KEY = "rn.side";
const EVENT = "rn:side-changed";

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
const read = () => {
  try {
    return localStorage.getItem(KEY) === "collapsed";
  } catch {
    return false;
  }
};

/** Remembers whether the desktop sidebar is collapsed to its icon rail (localStorage, default expanded). */
export function useSidebarCollapsed(): [boolean, (value: boolean) => void] {
  const collapsed = useSyncExternalStore(subscribe, read, () => false);
  const set = (value: boolean) => {
    try {
      localStorage.setItem(KEY, value ? "collapsed" : "expanded");
    } catch {
      /* private mode: state just is not remembered */
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return [collapsed, set];
}
