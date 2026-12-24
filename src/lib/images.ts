import "server-only";
import sharp from "sharp";
import { Problem } from "./action";
import { removeBackground } from "./cutout";
import { liftInk } from "./ink";

/** Read the picture and write a new one. Whatever else was in the file, including where a photo was taken, is left behind. */
export async function readImage(file: File, use: "logo" | "signature" | "photo" | "enclosure", clear = false): Promise<{ data: Buffer; w: number; h: number }> {
  if (!file.size) throw new Problem("Choose a picture first.");
  if (file.size > 8 * 1024 * 1024) throw new Problem("That picture is over 8 MB. Choose a smaller one.");
  try {
    const input = Buffer.from(await file.arrayBuffer());
    const opened = sharp(input, { limitInputPixels: 90_000_000 });
    const { format } = await opened.metadata();
    if (!format || !["png", "jpeg", "webp"].includes(format)) throw new Problem("Use a PNG, JPG or WebP picture.");
    let img = opened.rotate();
    if (use === "signature") {
      const ink = await liftInk(await img.png().toBuffer());
      if (!ink) throw new Problem("No signature showed up in that picture. Use dark ink on plain paper, close up.");
      img = sharp(ink);
    }
    if (use === "photo") img = img.resize(480, 480, { fit: "cover", position: "attention" });
    else if (use === "enclosure") img = img.resize(1800, 1800, { fit: "inside", withoutEnlargement: true });
    else {
      img = sharp(await img.resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).toBuffer());
      if (clear) img = sharp((await removeBackground(await img.png().toBuffer())) ?? (await img.toBuffer()));
      // Empty space round a logo would make it print smaller than its neighbours.
      try { img = sharp(await img.trim({ threshold: 10 }).toBuffer()); } catch { /* A picture of one colour has nothing to trim to. */ }
    }
    const { data, info } = use === "enclosure" ? await img.flatten({ background: "#fff" }).jpeg({ quality: 84 }).toBuffer({ resolveWithObject: true }) : await img.png().toBuffer({ resolveWithObject: true });
    return { data, w: info.width, h: info.height };
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw new Problem("That file couldn't be opened as a picture. Try saving it again as a PNG or JPG.");
  }
}
