// Writes the game's placeholder pixel art to public/assets (no dependencies).
// Replace any PNG with same-named, same-sized art and nothing else needs to change.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../public/assets/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};

function writePng(name, w, h, pixel) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) raw.set(pixel(x, y), y * (w * 4 + 1) + 1 + x * 4);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  writeFileSync(
    OUT + name,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', head),
      chunk('IDAT', deflateSync(raw)),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
  console.log(`${name} ${w}x${h}`);
}

const rgb = (hex, a = 255) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(a);
const CLEAR = [0, 0, 0, 0];
const OUTLINE = '#07060a';

/**
 * Draws a sprite from filled shapes onto a grid, then adds a 1px dark outline.
 * Shapes: [colorHex, x, y, w, h]; `mirror` also draws each shape flipped horizontally.
 */
function sprite(name, size, shapes, { mirror = [], glow } = {}) {
  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  const fill = ([c, x, y, w = 1, h = 1]) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) grid[j][i] = c;
  };
  for (const s of shapes) fill(s);
  for (const [c, x, y, w = 1, h = 1] of mirror) {
    fill([c, x, y, w, h]);
    fill([c, size - x - w, y, w, h]);
  }
  const near = (x, y, r) => {
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++)
        if (Math.abs(i) + Math.abs(j) <= r && grid[y + j]?.[x + i]) return true;
    return false;
  };
  writePng(name, size, size, (x, y) => {
    if (grid[y][x]) return rgb(grid[y][x]);
    if (near(x, y, 1)) return rgb(OUTLINE);
    if (glow && near(x, y, 2)) return rgb(glow, 150);
    if (glow && near(x, y, 3)) return rgb(glow, 60);
    return CLEAR;
  });
}

// --- Player: gothic power armour, glowing plasma-blue visor ---
const iron = '#4a4f5c', ironLit = '#737b8c', ironDark = '#2c2f39';
const gold = '#a8893f', cloak = '#5a1620', visor = '#5ff0ff';
sprite('player.png', 32, [
  // cloak behind the legs
  [cloak, 9, 14, 14, 14],
  // helmet
  [iron, 12, 3, 8, 9], [ironLit, 13, 3, 6, 2], [gold, 15, 1, 2, 4],
  [OUTLINE, 12, 7, 8, 3], [visor, 13, 8, 6, 1], ['#d8fdff', 15, 8, 2, 1],
  [ironDark, 14, 10, 4, 2],
  // torso
  [iron, 10, 13, 12, 9], [ironLit, 11, 13, 10, 2],
  [gold, 15, 14, 2, 7], [gold, 13, 16, 6, 1], ['#c3263a', 15, 16, 2, 1],
  // belt
  [ironDark, 11, 22, 10, 2], [gold, 15, 22, 2, 2],
], {
  mirror: [
    // pauldrons
    [iron, 5, 11, 6, 6], [ironLit, 6, 11, 4, 2], [gold, 5, 16, 6, 1],
    // arms and gauntlets
    [ironDark, 6, 17, 4, 5], [iron, 6, 22, 4, 3],
    // legs and boots
    [ironDark, 11, 24, 4, 4], [iron, 10, 27, 5, 3], [ironLit, 11, 27, 3, 1],
  ],
});

// --- Cultist swarm unit: hunched mutant in rags ---
sprite('cultist.png', 16, [
  ['#6e7a45', 5, 3, 6, 5], ['#8c9857', 6, 3, 4, 1],
  ['#4b3a33', 4, 8, 8, 5], ['#634c40', 5, 8, 6, 1], ['#2e231f', 7, 9, 2, 4],
  ['#b9b09a', 7, 7, 2, 1],
], {
  mirror: [
    ['#ff3b30', 6, 5, 1, 1], ['#6e7a45', 3, 3, 2, 1], ['#6e7a45', 2, 2, 1, 1],
    ['#6e7a45', 3, 9, 1, 3], ['#b9b09a', 2, 12, 1, 1], ['#2e231f', 5, 13, 2, 2],
  ],
});

// --- Brute: swollen, horned, iron-strapped ---
const flesh = '#7a4b52', fleshLit = '#9a6468', fleshDark = '#53323b';
sprite('brute.png', 24, [
  [flesh, 7, 8, 10, 10], [fleshLit, 8, 8, 8, 2],
  [fleshDark, 9, 3, 6, 6], [flesh, 10, 3, 4, 2],
  ['#3a3d45', 7, 13, 10, 2], ['#8a8f9c', 11, 13, 2, 2],
  ['#c9c0a4', 10, 8, 4, 1], [fleshDark, 11, 10, 2, 3],
], {
  mirror: [
    ['#b8ff3c', 10, 6, 1, 1], ['#c9c0a4', 7, 2, 2, 3], ['#c9c0a4', 6, 1, 1, 2],
    [flesh, 3, 8, 5, 5], [fleshLit, 4, 8, 3, 1], [fleshDark, 3, 13, 3, 5], [flesh, 2, 17, 5, 3],
    ['#3a3d45', 3, 15, 3, 1], [fleshDark, 7, 18, 4, 3], ['#2c2f39', 6, 20, 5, 3],
  ],
});

// --- Plasma bolt and warp crystal ---
sprite('plasma.png', 12, [
  ['#1f7bff', 4, 3, 4, 6], ['#1f7bff', 3, 4, 6, 4],
  ['#5ff0ff', 4, 4, 4, 4], ['#ffffff', 5, 5, 2, 2],
], { glow: '#1f9bff' });

sprite('crystal.png', 12, [
  ['#2fbf4a', 5, 3, 2, 6], ['#2fbf4a', 4, 4, 4, 4],
  ['#7dff6a', 5, 3, 1, 5], ['#7dff6a', 4, 4, 1, 3], ['#e4ffd8', 5, 4, 1, 2],
], { glow: '#39ff5a' });

// --- Floor: tileable trench flagstones, low contrast ---
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const stones = ['#1c1b20', '#1f1e23', '#1a1a1e', '#201e22'].map((c) => rgb(c));
writePng('floor.png', 32, 32, (x, y) => {
  const row = y >> 4;
  const bx = (x + row * 8) % 32; // offset courses still wrap at 32px
  const seam = y % 16 === 0 || bx % 16 === 0;
  const base = stones[row * 2 + (bx >> 4)];
  const n = hash(x, y);
  const shade = seam ? -10 : y % 16 === 1 ? 5 : n > 0.93 ? 7 : n < 0.08 ? -6 : 0;
  return [base[0] + shade, base[1] + shade, base[2] + shade, 255];
});
