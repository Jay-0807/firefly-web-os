#!/usr/bin/env node
// 把每张 room background PNG 的"外部填充"色（从 4 个角 flood-fill 蔓延）替换为透明
// 这样走廊地毯纹理就能从下方透出来

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const BG_DIR = path.resolve('./public/theater/assets/backgrounds');
const FILES = fs
  .readdirSync(BG_DIR)
  .filter((f) => f.startsWith('room_') && f.endsWith('.png'));

const COLOR_TOLERANCE = 28; // 0-255 距离

function colorDistance(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

async function processFile(filename) {
  const filePath = path.join(BG_DIR, filename);
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  if (channels !== 4) throw new Error('expected RGBA');

  const N = width * height;
  const visited = new Uint8Array(N);
  const queue = [];

  // 4 corners as flood-fill seeds
  const corners = [
    { x: 0, y: 0 },
    { x: width - 1, y: 0 },
    { x: 0, y: height - 1 },
    { x: width - 1, y: height - 1 },
  ];

  // 收集 4 个角的颜色作为 "exterior" 颜色集
  const seedColors = corners.map(({ x, y }) => {
    const idx = (y * width + x) * 4;
    return { r: data[idx], g: data[idx + 1], b: data[idx + 2] };
  });

  for (const c of corners) {
    const idx = c.y * width + c.x;
    if (visited[idx]) continue;
    queue.push(c.x, c.y);
    visited[idx] = 1;
  }

  // BFS flood fill：与任一 seed color 距离 < tolerance 的连通像素
  let toTransparent = 0;
  while (queue.length > 0) {
    const y = queue.pop();
    const x = queue.pop();
    const i = y * width + x;
    const off = i * 4;
    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];

    // 是否匹配任一 seed
    const matches = seedColors.some((sc) => colorDistance(r, g, b, sc.r, sc.g, sc.b) < COLOR_TOLERANCE);
    if (!matches) continue;

    data[off + 3] = 0; // alpha = 0
    toTransparent++;

    // 4 邻居
    const neighbors = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const ni = ny * width + nx;
      if (visited[ni]) continue;
      visited[ni] = 1;
      queue.push(nx, ny);
    }
  }

  // 写回 PNG
  await sharp(data, { raw: { width, height, channels: 4 } }).png().toFile(filePath);
  console.log(`✓ ${filename} (${toTransparent} px transparent, ${((toTransparent * 100) / N).toFixed(1)}%)`);
}

async function main() {
  console.log(`Processing ${FILES.length} room backgrounds...`);
  for (const f of FILES) {
    await processFile(f);
  }
  console.log(`Done`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
