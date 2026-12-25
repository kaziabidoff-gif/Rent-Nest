"use client";

import { useEffect, useRef, type ReactNode } from "react";

type ScrollRowProps = {
  className: string;
  children: ReactNode;
};

/** A horizontal card row that fades the edge on whichever side still has more to scroll. */
export function ScrollRow({ className, children }: ScrollRowProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const row = rowRef.current;
    if (!wrap || !row) return;
    const update = () => {
      wrap.classList.toggle("has-more-start", row.scrollLeft > 2);
      wrap.classList.toggle("has-more-end", row.scrollWidth - row.clientWidth - row.scrollLeft > 2);
    };
    update();
    row.addEventListener("scroll", update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(row);
    return () => {
      row.removeEventListener("scroll", update);
      resize.disconnect();
    };
  }, [children]);

  return (
    <div className="explore-row-wrap" ref={wrapRef}>
      <div className={className} ref={rowRef}>
        {children}
      </div>
      <span className="explore-row-fade is-start" aria-hidden="true" />
      <span className="explore-row-fade is-end" aria-hidden="true" />
    </div>
  );
}
