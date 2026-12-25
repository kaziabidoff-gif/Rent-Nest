"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const CLASS = "is-loading";
const FIRST_MIN_MS = 600;
const FIRST_WAIT_MS = 2200; // never wait for slow images/API longer than this
const NAV_MIN_MS = 250;
const MAX_MS = 8000; // first load
const NAV_MAX_MS = 4000; // navigation: a stuck or cancelled navigation never traps the page

/**
 * Controls the brand loading scene (<BrandLoader/>): shown on first load until the page, fonts and images are
 * ready, and on every in-app navigation until the new route has rendered. A minimum time keeps the animation from
 * flashing. While `html.is-loading` is set, page animations are paused (CSS), so they play when the scene lifts.
 * Safe without JS: the class is only ever added by script, and a timer always clears it.
 */
export function PageLoader() {
  const pathname = usePathname();
  const startedAt = useRef(0);
  const timers = useRef<number[]>([]);
  const firstRender = useRef(true);

  useEffect(() => {
    const root = document.documentElement;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scale = reduce ? 0.3 : 1;
    const clear = () => {
      timers.current.forEach((id) => window.clearTimeout(id));
      timers.current = [];
    };
    const finish = (minMs: number) => {
      const wait = Math.max(0, minMs * scale - (performance.now() - startedAt.current));
      timers.current.push(
        window.setTimeout(() => requestAnimationFrame(() => root.classList.remove(CLASS)), wait),
      );
    };
    const start = () => {
      clear();
      startedAt.current = performance.now();
      root.classList.add(CLASS);
      timers.current.push(window.setTimeout(() => root.classList.remove(CLASS), NAV_MAX_MS));
    };

    // First load: wait for window load and web fonts.
    if (root.classList.contains(CLASS) && firstRender.current) {
      startedAt.current = 0;
      // Fonts and a settled document are enough: waiting for every image (window "load") made first load feel slow.
      const ready = Promise.race([
        Promise.all([
          document.readyState !== "loading"
            ? Promise.resolve()
            : new Promise<void>((resolve) =>
                document.addEventListener("DOMContentLoaded", () => resolve(), { once: true }),
              ),
          document.fonts?.ready ?? Promise.resolve(),
        ]),
        new Promise<void>((resolve) => window.setTimeout(resolve, FIRST_WAIT_MS)),
      ]);
      void ready.then(() => finish(FIRST_MIN_MS));
    }
    firstRender.current = false;

    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      const anchor = (event.target as Element | null)?.closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (
        !anchor ||
        (anchor.target && anchor.target !== "_self") ||
        anchor.hasAttribute("download")
      )
        return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname) return; // same page, query or hash change: no scene
      start();
    };
    const onPop = () => start();
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
      clear();
    };
  }, []);

  // The route changed: lift the scene after the minimum time (only if a navigation scene is running).
  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains(CLASS) || startedAt.current === 0) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = Math.max(
      0,
      NAV_MIN_MS * (reduce ? 0.3 : 1) - (performance.now() - startedAt.current),
    );
    const id = window.setTimeout(
      () => requestAnimationFrame(() => root.classList.remove(CLASS)),
      wait,
    );
    return () => window.clearTimeout(id);
  }, [pathname]);

  return null;
}
