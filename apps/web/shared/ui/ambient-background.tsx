import type { ReactElement } from "react";

/**
 * Page backdrop (spec 12 §5.2, §20): soft colour glows plus defined abstract art drawn in brand-colour tints:
 * flowing shapes, topographic contour rings (a nod to the map), a dot grid, and housing-themed motifs: a skyline with windows that light up, map pins with ripples joined by a dashed route, floating houses, a key and drifting leaves (the nest). Decorative, fixed behind everything.
 * Colours come from the --art-* tokens so light and dark themes restyle it without markup changes.
 */
/** Skyline: deterministic [width, height] pairs so server and client render the same SVG. */
const FAR: Array<[number, number]> = [
  [90, 150],
  [60, 210],
  [110, 120],
  [70, 260],
  [100, 170],
  [80, 230],
  [120, 140],
  [64, 200],
  [96, 280],
  [84, 160],
  [110, 220],
  [70, 130],
  [100, 250],
  [90, 180],
  [76, 210],
  [104, 150],
  [88, 240],
];
const NEAR: Array<[number, number]> = [
  [120, 90],
  [80, 170],
  [140, 110],
  [70, 200],
  [130, 130],
  [90, 160],
  [150, 100],
  [84, 190],
  [120, 120],
  [96, 180],
  [140, 90],
  [80, 150],
  [128, 170],
  [100, 110],
  [90, 140],
];
const WINDOWS: Array<[number, number, number]> = [
  [212, 846, 0],
  [420, 812, 3],
  [640, 868, 6],
  [850, 820, 2],
  [1010, 858, 5],
  [1190, 826, 1],
  [1360, 860, 4],
  [1500, 830, 7],
];
const LEAVES: Array<[number, number, number, number]> = [
  [180, -40, 70, 0],
  [520, -60, 95, 18],
  [900, -30, 80, 34],
  [1240, -70, 105, 9],
  [1480, -50, 88, 27],
];
const PIN = "M0 0C-12 -18 -17 -27 -17 -34a17 17 0 1 1 34 0c0 7-5 16-17 34Z";
const HOUSE = "M0 30L30 4L60 30M8 24V58H52V24M24 58V38H36V58";
const KEY = "M0 0a11 11 0 1 0 0 .1M11 0H66M52 0V13M62 0V9";
const RING = "M0 170C110 40 290 14 420 108C550 202 528 346 382 410C236 474 52 430 0 170Z";

export function AmbientBackground() {
  return (
    <div className="ambient" aria-hidden="true">
      <span className="ambient-blob a" />
      <span className="ambient-blob b" />
      <span className="ambient-blob c" />
      <svg
        className="ambient-art"
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <defs>
          <path id="ring" d={RING} />
          <pattern id="art-dots" width="26" height="26" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.6" className="art-dot" />
          </pattern>
          <radialGradient id="art-fade" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="art-dot-mask">
            <rect width="1600" height="1000" fill="url(#art-fade)" />
          </mask>
        </defs>
        <path
          className="art-shape s1"
          d="M-120 -60H760C700 130 570 210 410 262C240 318 70 286 -120 420Z"
        />
        <path
          className="art-shape s2"
          d="M1720 110C1520 150 1390 300 1368 470C1346 650 1490 756 1720 780Z"
        />
        <path
          className="art-shape s3"
          d="M260 1120C400 900 640 810 880 856C1100 898 1236 1010 1320 1120Z"
        />
        <circle className="art-sun" cx="1262" cy="196" r="46" />
        <g mask="url(#art-dot-mask)">
          <rect
            className="art-dots"
            x="1020"
            y="40"
            width="560"
            height="420"
            fill="url(#art-dots)"
          />
        </g>
        <g className="art-rings r1" transform="translate(-60 560)">
          {Array.from({ length: 9 }, (_, i) => (
            <use
              key={i}
              href="#ring"
              transform={`translate(${-i * 22} ${-i * 18}) scale(${1 + i * 0.13})`}
            />
          ))}
        </g>
        <g className="art-rings r2" transform="translate(1180 -40) rotate(160 210 210)">
          {Array.from({ length: 8 }, (_, i) => (
            <use
              key={i}
              href="#ring"
              transform={`translate(${-i * 16} ${-i * 14}) scale(${1 + i * 0.12})`}
            />
          ))}
        </g>
        <g className="art-city far">{skyline(FAR, 1000)}</g>
        <g className="art-city near">{skyline(NEAR, 1000)}</g>
        {WINDOWS.map(([x, y, d], i) => (
          <rect
            key={i}
            className="art-window"
            x={x}
            y={y}
            width="9"
            height="12"
            rx="1.5"
            style={{ animationDelay: `${d}s` }}
          />
        ))}
        <path className="art-route" d="M470 560C640 430 760 640 940 470S1210 300 1440 420" />
        {[
          [470, 560, 0],
          [940, 470, 1.4],
          [1440, 420, 2.8],
        ].map(([x, y, d]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <ellipse
              className="art-ripple"
              cx="0"
              cy="0"
              rx="26"
              ry="9"
              style={{ animationDelay: `${d}s` }}
            />
            <g className="art-pin" style={{ animationDelay: `${d}s` }}>
              <path d={PIN} />
              <circle cx="0" cy="-34" r="6" />
            </g>
          </g>
        ))}
        {[
          [150, 220, 0],
          [1300, 640, 5],
          [700, 90, 9],
        ].map(([x, y, d]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <g className="art-house" style={{ animationDelay: `-${d}s` }}>
              <path d={HOUSE} />
            </g>
          </g>
        ))}
        <g transform="translate(300 760) rotate(-24)">
          <g className="art-key">
            <path d={KEY} />
          </g>
        </g>
        {LEAVES.map(([x, y, size, d], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <g
              className="art-leaf"
              style={{ animationDelay: `-${d}s`, animationDuration: `${52 + i * 7}s` }}
            >
              <path d="M0 0C10-14 26-14 34 0C26 14 10 14 0 0Z" transform={`scale(${size / 40})`} />
              <path className="art-vein" d="M2 0H30" transform={`scale(${size / 40})`} />
            </g>
          </g>
        ))}
      </svg>
    </div>
  );
}

/** A row of rectangular towers along the bottom edge, cycling the width/height list. */
function skyline(list: Array<[number, number]>, base: number) {
  let x = -20;
  const out = [] as ReactElement[];
  for (let i = 0; x < 1640; i++) {
    const [w, h] = list[i % list.length];
    out.push(<rect key={i} x={x} y={base - h} width={w - 6} height={h + 4} rx="3" />);
    x += w;
  }
  return out;
}
