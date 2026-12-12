import "./provider.css";

export default function ProviderLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <main className="provider-page">{children}</main>;
}
