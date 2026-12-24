import sharp from "sharp";

const NEAR = 16, SAME = 7;

/**
 * Take a plain background off a logo. Only the colour that reaches the picture's edge goes, along with enclosed patches of
 * exactly that colour such as the middle of an O, so white or black inside the artwork stays.
 * Returns null when there is no plain background to take off.
 */
export async function removeBackground(input: Buffer): Promise<Buffer | null> {
  const { data: px, info } = await sharp(input).ensureAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info, n = w * h;
  if (info.channels !== 4 || w < 8 || h < 8) return null;

  // The background is whatever colour most of the border has.
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  if (border.filter((i) => px[i * 4 + 3] < 250).length > border.length / 10) return null; // Already clear.
  const middle = (c: number) => border.map((i) => px[i * 4 + c]).sort((a, b) => a - b)[border.length >> 1];
  const bg = [middle(0), middle(1), middle(2)];
  const off = (i: number) => Math.max(Math.abs(px[i * 4] - bg[0]), Math.abs(px[i * 4 + 1] - bg[1]), Math.abs(px[i * 4 + 2] - bg[2]));
  if (border.filter((i) => off(i) <= NEAR).length < border.length * 0.6) return null; // A photograph, or a picture that fills its frame.

  const gone = new Uint8Array(n), seen = new Uint8Array(n), stack = new Int32Array(n);
  const flood = (from: number[], near: number, out: Uint8Array): Int32Array => {
    let top = 0, count = 0;
    const found = new Int32Array(n);
    const add = (i: number) => { if (!out[i] && off(i) <= near) { out[i] = 1; stack[top++] = i; } };
    from.forEach(add);
    while (top) {
      const i = stack[--top], x = i % w;
      found[count++] = i;
      if (x) add(i - 1);
      if (x < w - 1) add(i + 1);
      if (i >= w) add(i - w);
      if (i < n - w) add(i + w);
    }
    return found.subarray(0, count);
  };
  flood(border, NEAR, gone);

  // On a coloured background the holes in letters would show as patches of it on white paper. White ones wouldn't.
  if (Math.min(...bg) < 235) {
    seen.set(gone);
    for (let i = 0; i < n; i++) {
      if (seen[i] || off(i) > SAME) continue;
      const patch = flood([i], SAME, seen);
      if (patch.length < n / 4000) continue;
      let sum = 0;
      for (const k of patch) sum += off(k);
      if (sum / patch.length < 1.5) for (const k of patch) gone[k] = 1;
    }
  }

  // Edge pixels are part logo, part background: work out how much of each, and keep only the logo's share.
  const out = Buffer.from(px);
  for (let i = 0; i < n; i++) {
    if (gone[i]) { out.fill(0, i * 4, i * 4 + 4); continue; }
    const x = i % w, y = (i / w) | 0;
    let edge = false;
    for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h && gone[Y * w + X]) { edge = true; break; }
    }
    if (!edge) continue;
    let a = 0;
    for (let c = 0; c < 3; c++) { const v = px[i * 4 + c], b = bg[c]; a = Math.max(a, v > b ? (v - b) / (255 - b) : v < b ? (b - v) / b : 0); }
    if (a >= 1) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = a ? Math.max(0, Math.min(255, Math.round((px[i * 4 + c] - bg[c] * (1 - a)) / a))) : 0;
    out[i * 4 + 3] = Math.round(a * px[i * 4 + 3]);
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
