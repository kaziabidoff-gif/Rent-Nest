/** Re-mounts on every navigation, so each page fades and rises in (CSS `.route-enter`). The content itself is untouched. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="route-enter">{children}</div>;
}
