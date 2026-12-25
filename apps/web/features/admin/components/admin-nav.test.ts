import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readdirSync } from "node:fs";
import { ADMIN_GROUPS, isAdminPage } from "./admin-nav";

const pages = ADMIN_GROUPS.flatMap((group) => group.pages);

test("every admin page is still in the menu", () => {
  const folder = new URL("../../../app/admin/", import.meta.url);
  const routes = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(new URL(`${entry.name}/page.tsx`, folder)))
    .map((entry) => `/admin/${entry.name}`);
  const listed = new Set(pages.map((page) => page.href));
  assert.deepEqual(
    routes.filter((route) => !listed.has(route)),
    [],
  );
});

test("one page is current at a time, including a listing under All listings", () => {
  for (const path of ["/admin", "/admin/listings", "/admin/listings/abc", "/admin/users/abc"])
    assert.equal(pages.filter((page) => isAdminPage(page, path)).length, 1, path);
});
