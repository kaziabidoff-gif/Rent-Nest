import Link from "next/link";
import { SymbolIcon, type SymbolName } from "../icons/symbol-icon";
import "./side-nav.css";

export type SideNavItem = {
  href: string;
  label: string;
  icon: SymbolName;
  active: boolean;
};

/** The dashboards' left menu on a computer. A phone uses the bottom bar, so this is hidden there. */
export function SideNav({ items, label }: { items: SideNavItem[]; label: string }) {
  return (
    <nav className="side-menu" aria-label={label}>
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.active ? "page" : undefined}>
          <SymbolIcon name={item.icon} size={22} />
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
