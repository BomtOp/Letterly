import sharp from "sharp";

const SIDE = 2200;

/** Slide a window over every row and column, keeping the largest (or smallest) value in it. */
function spread(src: Float32Array, w: number, h: number, r: number, most: boolean): Float32Array<ArrayBuffer> {
  const pass = (from: Float32Array, across: boolean) => {
    const to = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = from[y * w + x];
      for (let d = -r; d <= r; d++) {
        const X = across ? x + d : x, Y = across ? y : y + d;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const n = from[Y * w + X];
        if (most ? n > v : n < v) v = n;
      }
      to[y * w + x] = v;
    }
    return to;
  };
  return pass(pass(src, true), false);
}

/**
 * Lift a signature off a photograph of paper: uneven light, paper grain and stray specks go, the ink stays, in one even colour.
 * Returns null when there is no writing to find. A picture that already has a clear background comes back as it is, trimmed.
 */
export async function liftInk(input: Buffer): Promise<Buffer | null> {
  const small = sharp(input).toColourspace("srgb").resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true });
  const { data: px, info: { width: w, height: h } } = await small.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = w * h;
  let clear = 0;
  for (let i = 0; i < n; i++) if (px[i * 4 + 3] < 20) clear++;
  if (clear > n * 0.2) return sharp(await small.png().toBuffer()).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 5 }).png().toBuffer();

  // The paper's own brightness, spot by spot: brighten away the thin strokes, then smooth.
  const cell = 16, cw = Math.ceil(w / cell), ch = Math.ceil(h / cell);
  const light = (i: number) => 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2];
  const sums = new Float32Array(cw * ch), counts = new Float32Array(cw * ch);
  for (let i = 0; i < n; i++) { const k = ((((i / w) | 0) / cell) | 0) * cw + (((i % w) / cell) | 0); sums[k] += light(i); counts[k]++; }
  const paper = spread(sums.map((s, k) => s / counts[k]), cw, ch, 3, true);
  const smooth = await sharp(Buffer.from(Uint8Array.from(paper)), { raw: { width: cw, height: ch, channels: 1 } }).blur(3).resize(w, h, { fit: "fill", kernel: "cubic" }).extractChannel(0).raw().toBuffer();

  const dark = new Float32Array(n);
  for (let i = 0; i < n; i++) dark[i] = Math.max(0, 1 - light(i) / Math.max(1, smooth[i]));
  // Light catches the middle of a pen stroke, so close it up again.
  const closed = spread(spread(dark, w, h, 2, true), w, h, 2, false);

  // Join up what is written, and drop specks away from it.
  const group = new Int32Array(n).fill(-1), stack: number[] = [];
  const parts: { size: number; x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let s = 0; s < n; s++) {
    if (group[s] >= 0 || closed[s] < 0.22) continue;
    const p = { size: 0, x1: w, y1: h, x2: 0, y2: 0 }, id = parts.push(p) - 1;
    stack.push(s); group[s] = id;
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i / w) | 0;
      p.size++; p.x1 = Math.min(p.x1, x); p.x2 = Math.max(p.x2, x); p.y1 = Math.min(p.y1, y); p.y2 = Math.max(p.y2, y);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const X = x + dx, Y = y + dy, j = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && group[j] < 0 && closed[j] >= 0.22) { group[j] = id; stack.push(j); }
      }
    }
  }
  const main = parts.reduce<(typeof parts)[number] | null>((a, b) => (!a || b.size > a.size ? b : a), null);
  if (!main || main.size < 150 || main.size > n * 0.3) return null;
  const keep = parts.map((p) => {
    const x = (p.x1 + p.x2) / 2, y = (p.y1 + p.y2) / 2;
    return p.size >= main.size * 0.1 || (p.size >= main.size * 0.004 && x >= main.x1 && x <= main.x2 && y >= main.y1 && y <= main.y2);
  });
  const near = new Float32Array(n);
  for (let i = 0; i < n; i++) if (group[i] >= 0 && keep[group[i]]) near[i] = 1;
  const reach = spread(near, w, h, 2, true);

  // The pen's colour, with the tint of the light taken out.
  const ink: number[][] = [[], [], []], white: number[][] = [[], [], []];
  for (let i = 0; i < n; i++) {
    if (near[i] && dark[i] > 0.5) for (let c = 0; c < 3; c++) ink[c].push(px[i * 4 + c]);
    else if (!reach[i] && i % 37 === 0) for (let c = 0; c < 3; c++) white[c].push(px[i * 4 + c]);
  }
  const mid = (a: number[], or: number) => (a.length ? a.sort((x, y) => x - y)[a.length >> 1] : or);
  const colour = ink.map((v, c) => Math.min(255, (mid(v, 30) / Math.max(1, mid(white[c], 255))) * 255 * 0.35));

  const out = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    if (!reach[i]) continue;
    const t = Math.min(1, Math.max(0, (closed[i] - 0.1) / 0.2));
    for (let c = 0; c < 3; c++) out[i * 4 + c] = colour[c];
    out[i * 4 + 3] = Math.round(255 * t * t * (3 - 2 * t));
  }
  return sharp(await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 5 }).png().toBuffer();
}
