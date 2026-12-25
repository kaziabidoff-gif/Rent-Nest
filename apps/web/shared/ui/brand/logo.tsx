import Link from "next/link";

/**
 * Rent & Nest mark: a roof over a nest (two soft arcs) on a Forest tile with a Sand sun. Brand colours only.
 * Each part animates in when the logo first shows (tile pops, roof drops, nest arcs draw, sun rises), then the
 * sun twinkles now and then. All CSS; see `.logo` rules in surfaces.css.
 */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      className="logo-mark"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect className="logo-tile" width="48" height="48" rx="14" fill="#234B40" />
      <path
        className="logo-roof"
        d="M24 11 10.500 22.500h3.500V35h20V22.500h3.500z"
        fill="#F6F4ED"
      />
      <path
        className="logo-arc a"
        pathLength="1"
        d="M17.500 30c2.200 3 10.800 3 13 0"
        fill="none"
        stroke="#234B40"
        strokeWidth="2.600"
        strokeLinecap="round"
      />
      <path
        className="logo-arc b"
        pathLength="1"
        d="M19.500 27.500c1.800 2 7.200 2 9 0"
        fill="none"
        stroke="#A8B9A0"
        strokeWidth="2.200"
        strokeLinecap="round"
      />
      <circle className="logo-sun" cx="35" cy="13" r="3.200" fill="#D9A66F" />
    </svg>
  );
}

/** Mark plus wordmark, linking home. `compact` shows the mark only (tight headers). The wordmark's three parts slide in one after another. */
export function Logo({ compact = false, href = "/" }: { compact?: boolean; href?: string }) {
  return (
    <Link className="brand logo" href={href} aria-label="Rent & Nest">
      <LogoMark />
      {!compact && (
        <span className="logo-word" aria-hidden="true">
          <span className="w1">rent</span>
          <span className="w2">&amp;</span>
          <span className="w3">nest</span>
        </span>
      )}
    </Link>
  );
}
