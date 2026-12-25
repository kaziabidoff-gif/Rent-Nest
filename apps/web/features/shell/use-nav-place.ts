import { usePathname, useSearchParams } from "next/navigation";

/** Where the person is, for highlighting navigation. The map is a view of search, not a path of its own. */
export function useNavPlace() {
  const pathname = usePathname();
  const onMap = useSearchParams().get("view") === "map";
  return pathname === "/listings" && onMap ? "/listings?view=map" : pathname;
}
