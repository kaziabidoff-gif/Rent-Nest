/**
 * Live check of the presigned upload flow against the configured S3-compatible bucket (R2 or Tigris).
 * Uses the same createR2Storage code path as the API, uploads a small test object the way the browser does
 * (PUT with only a Content-Type header), verifies it with HEAD and a signed GET, then deletes it.
 *
 * Run: pnpm --filter @rent-nest/api storage:verify
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createR2Storage } from "../src/modules/listings/media/r2-storage";

async function main() {
  const storage = createR2Storage();
  if (!storage.isConfigured())
    throw new Error(
      "Storage is not configured: set S3_ENDPOINT (or R2_ACCOUNT_ID), R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET_NAME.",
    );

  const key = `listings/_verify/${randomUUID()}-probe.png`;
  // 1x1 transparent PNG.
  const body = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  );
  const contentType = "image/png";

  const uploadUrl = await storage.createPresignedPutUrl(key, contentType, body.length, 300);
  const parsed = new URL(uploadUrl);
  console.log(`PUT ${parsed.origin}${parsed.pathname}`);
  console.log(`  signed headers: ${parsed.searchParams.get("X-Amz-SignedHeaders")}`);

  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body,
  });
  console.log(`  -> ${put.status} ${put.statusText}`);
  if (!put.ok) {
    console.error(await put.text());
    process.exitCode = 1;
    return;
  }

  let uploaded = true;
  try {
    const head = await storage.headObject(key);
    console.log(
      `HEAD -> ${head ? `contentType=${head.contentType} size=${head.sizeBytes}` : "not found"}`,
    );
    if (!head || head.sizeBytes !== body.length) process.exitCode = 1;

    const get = await fetch(await storage.createPresignedDownloadUrl(key, 60));
    const bytes = Buffer.from(await get.arrayBuffer());
    console.log(
      `signed GET -> ${get.status}, ${bytes.length} bytes, matches upload: ${bytes.equals(body)}`,
    );
    if (!get.ok || !bytes.equals(body)) process.exitCode = 1;
  } finally {
    if (uploaded) {
      await storage.deleteObject(key);
      uploaded = false;
      console.log(
        `DELETE -> done; HEAD after delete: ${(await storage.headObject(key)) === null ? "gone" : "still present"}`,
      );
    }
  }
  console.log(
    process.exitCode ? "FAILED" : "OK: presigned upload flow works against the live bucket.",
  );
}

main().catch((error: unknown) => {
  console.error("FAILED:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
