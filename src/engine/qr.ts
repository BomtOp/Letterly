/**
 * Minimal, zero-dependency QR Code SVG generator (Byte mode, Error Correction L, Versions 1–6).
 * Runs offline inside Puppeteer and Next.js without external APIs or native binaries.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  let gen = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], GF_EXP[i]);
    }
    gen = next;
  }
  const res = new Uint8Array(ecLen);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.copyWithin(0, 1);
    res[ecLen - 1] = 0;
    for (let j = 0; j < ecLen; j++) res[j] ^= gfMul(gen[j + 1], factor);
  }
  return res;
}

// [version, size, dataCodewords (EC-L), ecCodewordsPerBlock, alignmentCenters]
const VERSIONS: [number, number, number, number, number[]][] = [
  [1, 21, 19, 7, []],
  [2, 25, 34, 10, [6, 18]],
  [3, 29, 55, 15, [6, 22]],
  [4, 33, 80, 20, [6, 26]],
  [5, 37, 108, 26, [6, 30]],
  [6, 41, 136, 18, [6, 34]],
];

export function qrSvg(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const v = VERSIONS.find(([, , cap]) => bytes.length + 2 <= cap) ?? VERSIONS[VERSIONS.length - 1];
  const [, size, dataCap, ecLen, align] = v;

  // Build bit stream: 0100 (byte mode) + 8-bit length + bytes + terminator + pad
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4);
  pushBits(Math.min(bytes.length, dataCap - 2), 8);
  for (let i = 0; i < Math.min(bytes.length, dataCap - 2); i++) pushBits(bytes[i], 8);
  pushBits(0, Math.min(4, dataCap * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(dataCap);
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
    data[i] = b;
  }
  for (let i = bits.length / 8, p = 0; i < dataCap; i++, p++) data[i] = p % 2 === 0 ? 0xec : 0x11;

  // Single block for v1..5; 2 blocks for v6
  const blocks = v[0] === 6 ? 2 : 1;
  const bLen = dataCap / blocks;
  const dBlocks = Array.from({ length: blocks }, (_, i) => data.slice(i * bLen, (i + 1) * bLen));
  const eBlocks = dBlocks.map((b) => rsEncode(b, ecLen));
  const codewords: number[] = [];
  for (let i = 0; i < bLen; i++) for (let b = 0; b < blocks; b++) codewords.push(dBlocks[b][i]);
  for (let i = 0; i < ecLen; i++) for (let b = 0; b < blocks; b++) codewords.push(eBlocks[b][i]);

  const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const set = (r: number, c: number, val: number) => { if (r >= 0 && r < size && c >= 0 && c < size) grid[r][c] = val; };

  const finder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const on = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      set(r0 + r, c0 + c, on ? 1 : 0);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0 ? 1 : 0); set(i, 6, i % 2 === 0 ? 1 : 0); }
  for (const r of align) for (const c of align) {
    if (grid[r][c] !== -1) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1 ? 1 : 0);
    }
  }
  set(size - 8, 8, 1);

  // Reserve format info (EC-L = 01, Mask 0 = 000 -> format bits 111011111000100)
  const fmt = 0b111011111000100;
  const fBit = (i: number) => (fmt >> (14 - i)) & 1;
  for (let i = 0; i < 6; i++) { set(8, i, fBit(i)); set(i, 8, fBit(14 - i)); }
  set(8, 7, fBit(6)); set(8, 8, fBit(7)); set(7, 8, fBit(8));
  for (let i = 0; i < 7; i++) set(size - 1 - i, 8, fBit(i));
  for (let i = 0; i < 8; i++) set(8, size - 8 + i, fBit(7 + i));

  // Place data bits with mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const up = ((size - 1 - right) >> 1) % 2 === 0;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (const c of [right, right - 1]) {
        if (grid[r][c] !== -1) continue;
        const cw = codewords[bitIdx >> 3] ?? 0;
        const bit = (cw >> (7 - (bitIdx & 7))) & 1;
        grid[r][c] = bit ^ ((r + c) % 2 === 0 ? 1 : 0);
        bitIdx++;
      }
    }
  }

  let path = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === 1) path += `M${c + 2},${r + 2}h1v1h-1z`;
    }
  }
  const dim = size + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}
