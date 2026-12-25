"use client";

import { useEffect, useRef } from "react";

/**
 * Keeps a glass "pill" under the active link of a nav. It measures the child marked aria-current="page"
 * and writes --ind-x / --ind-w on the container; CSS moves the pill with a transform transition. The first
 * measurement happens before the transition class is added so the pill never slides in from nowhere.
 */
export function useSlidingIndicator<T extends HTMLElement>(deps: ReadonlyArray<unknown>) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const place = () => {
      const active = node.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) {
        node.style.setProperty("--ind-on", "0");
        return;
      }
      node.style.setProperty("--ind-x", `${active.offsetLeft}px`);
      node.style.setProperty("--ind-w", `${active.offsetWidth}px`);
      node.style.setProperty("--ind-y", `${active.offsetTop}px`);
      node.style.setProperty("--ind-h", `${active.offsetHeight}px`);
      node.style.setProperty("--ind-on", "1");
      // Centre the active tab inside its own scroller only. scrollIntoView would also scroll the page (and jumps it for fixed bars).
      if (node.scrollWidth > node.clientWidth)
        node.scrollTo({
          left: active.offsetLeft - (node.clientWidth - active.offsetWidth) / 2,
          behavior: "smooth",
        });
    };
    place();
    const frame = requestAnimationFrame(() => node.classList.add("is-ready"));
    const observer = new ResizeObserver(place);
    observer.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}
