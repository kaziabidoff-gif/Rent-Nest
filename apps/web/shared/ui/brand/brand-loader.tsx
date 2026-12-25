import { LogoMark } from "./logo";
import "./brand-loader.css";

/**
 * Full-screen loading scene: the Rent & Nest mark and wordmark over slowly flowing hydro-painted (water-marbled)
 * colour. Server-rendered and hidden by CSS; `html.is-loading` (set by the head script, then managed by
 * <PageLoader/>) fades it in. Decorative to sighted users; screen readers get a polite "Loading" status.
 */
export function BrandLoader() {
  return (
    <div
      className="brand-loader"
      id="brand-loader"
      role="status"
      aria-live="polite"
      aria-label="Loading Rent & Nest"
    >
      <span className="bl-paint a" aria-hidden="true" />
      <span className="bl-paint b" aria-hidden="true" />
      <span className="bl-paint c" aria-hidden="true" />
      <div className="bl-center" aria-hidden="true">
        <div className="bl-mark">
          <span className="bl-ring r1" />
          <span className="bl-ring r2" />
          <LogoMark size={96} />
        </div>
        <div className="bl-word">
          <span className="w1">rent</span>
          <span className="w2">&amp;</span>
          <span className="w3">nest</span>
        </div>
        <div className="bl-bar">
          <i />
        </div>
      </div>
    </div>
  );
}
