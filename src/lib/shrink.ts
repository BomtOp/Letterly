import { plainPicture } from "./heic";

const ROOM = 4_000_000; // The host turns away requests over 4.5 MB.

/** Make a big picture small enough to send. Anything already small, or that the browser can't read, goes as it is. */
export async function shrink(given: File): Promise<File> {
  const file = await plainPicture(given);
  if (file.size <= ROOM) return file;
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!picture) return file;
  // A PNG may have a clear background, which JPEG would fill in.
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
  try {
    for (let side = 2400; side >= 600; side = Math.round(side * 0.7)) {
      const k = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(picture.width * k); canvas.height = Math.round(picture.height * k);
      const c = canvas.getContext("2d");
      if (!c) return file;
      c.imageSmoothingQuality = "high";
      c.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.9));
      if (blob && blob.size <= ROOM) return new File([blob], file.name, { type });
    }
    return file;
  } finally { picture.close(); }
}
