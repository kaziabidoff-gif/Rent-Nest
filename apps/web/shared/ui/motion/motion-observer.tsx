"use client";

import { useEffect } from "react";

/** Elements that animate in the first time they scroll into view (CSS in styles/12-reveal-placement.css keys off `.in-view`). */
const TARGETS =
  ".icon-badge,.section-card,.landing-card,.easier-card,.stat-card,.action-tile,.card-shell,.state-box,.how-grid li,.landing-host,.tip-tile,.footer-brand,.footer-group,.logo,.landing-signin,.landing-map,.landing-section>h2,.hero-copy>*,.panel,.apply-card,.apply-form,.filter-drawer,.about,.review-card,.landing-easier li,.notifications-list li,.attention-list li,.admin-panel,.admin-stat,.admin-table-wrap,.admin-soon-card,.admin-page-head";

/**
 * Adds `.in-view` once an element is visible, staggering elements that appear together (60 ms apart, max 8).
 * Handles content added later (route changes, fetched lists) with a MutationObserver. Reduced-motion users and
 * browsers without IntersectionObserver get everything revealed immediately. The head script sets `js-motion` on
 * <html>; without it nothing is hidden, and a CSS failsafe reveals anything this component misses after 3 s.
 */
export function MotionObserver() {
  // While the page scrolls, the decorative backdrop pauses (CSS: html.is-scrolling) so the GPU only blurs what moves.
  useEffect(() => {
    let timer = 0;
    const root = document.documentElement;
    const onScroll = () => {
      root.classList.add("is-scrolling");
      window.clearTimeout(timer);
      timer = window.setTimeout(() => root.classList.remove("is-scrolling"), 160);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined") {
      const reveal = () =>
        document.querySelectorAll(TARGETS).forEach((el) => el.classList.add("in-view"));
      reveal();
      const mo = new MutationObserver(reveal);
      mo.observe(document.body, { childList: true, subtree: true });
      return () => mo.disconnect();
    }
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) =>
              a.boundingClientRect.top - b.boundingClientRect.top ||
              a.boundingClientRect.left - b.boundingClientRect.left,
          );
        visible.forEach((entry, i) => {
          const el = entry.target as HTMLElement;
          el.style.setProperty("--stagger", `${Math.min(i, 8) * 60}ms`);
          el.classList.add("in-view");
          io.unobserve(el);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    const seen = new WeakSet<Element>();
    const scan = (root: ParentNode) =>
      root.querySelectorAll(TARGETS).forEach((el) => {
        if (seen.has(el) || el.classList.contains("in-view")) return;
        seen.add(el);
        io.observe(el);
      });
    scan(document);
    const mo = new MutationObserver((records) =>
      records.forEach((record) =>
        record.addedNodes.forEach((node) => {
          if (node instanceof Element) {
            if (node.matches(TARGETS) && !seen.has(node)) {
              seen.add(node);
              io.observe(node);
            }
            scan(node);
          }
        }),
      ),
    );
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);
  return null;
}
