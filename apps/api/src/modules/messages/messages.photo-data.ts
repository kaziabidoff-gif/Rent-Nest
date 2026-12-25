import sharp from "sharp";
import { MessageError } from "./messages.errors";

const FORMATS = new Set(["jpeg", "png", "webp"]);

/** Re-encodes the picture, which turns it upright and drops its location and camera data. */
export async function removePhotoData(file: Buffer) {
  try {
    const image = sharp(file);
    const { format } = await image.metadata();
    if (!format || !FORMATS.has(format)) throw new Error("unsupported");
    return { body: await image.rotate().toBuffer(), format };
  } catch {
    throw new MessageError(400, "INVALID_PHOTO", "Send a JPG, PNG or WebP photo up to 5 MB.");
  }
}
