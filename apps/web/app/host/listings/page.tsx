import { LongTermList } from "../../../features/host/components/long-term-list";

export default async function HostListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const { saved } = await searchParams;
  return <LongTermList saved={saved} />;
}
