import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { removePhotoData } from "./messages.photo-data";

test("a photo comes out without its hidden camera data", async () => {
  const original = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#234b40" },
  })
    .withExif({ IFD0: { Copyright: "secret place" } })
    .jpeg()
    .toBuffer();
  assert.ok((await sharp(original).metadata()).exif);

  const { body, format } = await removePhotoData(original);
  assert.equal(format, "jpeg");
  assert.equal((await sharp(body).metadata()).exif, undefined);
});

test("a file that is not a photo is refused", async () => {
  await assert.rejects(removePhotoData(Buffer.from("not a photo")), { code: "INVALID_PHOTO" });
});
