/** What pickers offer when they ask for a picture. iPhones keep theirs as HEIC. */
export const PICTURES = "image/png,image/jpeg,image/webp,image/heic,image/heif,.heic,.heif";
export const isHeic = (f: File) => /^image\/hei[cf]/.test(f.type) || /\.hei[cf]$/i.test(f.name);
/** Turns an iPhone photo into a JPEG, in the browser. Safari can read them by itself; everyone else fetches the reader the first time one turns up. */
export async function plainPicture(file: File): Promise<File> {
  if (!isHeic(file)) return file;
  const own = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  let blob: Blob | null;
  if (own) {
    const canvas = document.createElement("canvas");
    canvas.width = own.width; canvas.height = own.height;
    canvas.getContext("2d")!.drawImage(own, 0, 0); own.close();
    blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  } else blob = await import("heic-to").then(({ heicTo }) => heicTo({ blob: file, type: "image/jpeg", quality: 0.9 })).catch(() => null);
  return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
}
