#!/usr/bin/env node
// 从每张 room PNG 八边形 silhouette 提取地板菱形
// 算法（按用户思路）：
//   1) bottom vertex = 最低 opaque 行 x 中点
//   2) 从 bottom 起顺左下边斜率 dx/dy 往上爬；初始斜率 = 头 5 行平均
//      继续爬只要 leftEdge[y] 仍满足 xB + slope*(y-yB) 容差 ≤ 3 px
//      斜率突变处 = 八边形 lower-left vertex = 地板左顶点
//   3) 同上对右侧
//   4) 镜像得到 top vertex；4 顶点构成地板菱形
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const BG_DIR = path.resolve('./public/theater/assets/backgrounds');
const OUT = path.resolve('./scripts/theater/floor-diamonds.json');
const ALPHA_THRESH = 128;
const SLOPE_SKIP = 20;   // 跳过底前景物件（railings/desks/doormat）干扰
const SLOPE_SAMPLE = 30; // 取样行数
const TRACE_TOL = 8;     // 容差
const ASSUME_SLOPE = 2;  // 2:1 iso 假定斜率
const SLOPE_MIN = 1.0;   // 合理斜率下限
const SLOPE_MAX = 4.0;   // 合理斜率上限（warehouse 实际 PNG 可能比 2:1 更扁）

const ROOM_IDS = [
  'ceo_office',
  'meeting_room',
  'operations',
  'marketing',
  'tech',
  'service',
  'product',
  'warehouse',
];

async function detectFloor(roomId) {
  const file = path.join(BG_DIR, `room_${roomId}.png`);
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const isOpaque = (x, y) => data[(y * width + x) * 4 + 3] > ALPHA_THRESH;

  // 每行 leftmost / rightmost opaque
  const leftEdge = new Array(height).fill(-1);
  const rightEdge = new Array(height).fill(-1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isOpaque(x, y)) { leftEdge[y] = x; break; }
    }
    for (let x = width - 1; x >= 0; x--) {
      if (isOpaque(x, y)) { rightEdge[y] = x; break; }
    }
  }

  // Bottom vertex
  let yB = -1;
  for (let y = height - 1; y >= 0; y--) {
    if (leftEdge[y] >= 0) { yB = y; break; }
  }
  if (yB < 0) throw new Error(`no opaque pixels: ${roomId}`);
  const xB = (leftEdge[yB] + rightEdge[yB]) / 2;

  // 跳过底点附近 anti-aliasing 区，从 yB-SKIP 到 yB-SAMPLE 取样算斜率
  function avgSlope(edge, expectedSign /* -1 left, +1 right */) {
    let sum = 0;
    let n = 0;
    const yStart = yB - SLOPE_SKIP;
    const yEnd = Math.max(0, yB - SLOPE_SKIP - SLOPE_SAMPLE);
    for (let y = yStart; y >= yEnd; y--) {
      if (edge[y] < 0) break;
      const dx = edge[y] - xB;
      const dy = y - yB; // negative
      sum += dx / dy;
      n++;
    }
    const fallback = ASSUME_SLOPE * (expectedSign === +1 ? -1 : +1);
    if (n === 0) return fallback;
    const avg = sum / n;
    // 容错：斜率超出 [1.5, 2.5] 范围 → fallback 假定 2:1 iso
    if (Math.abs(avg) > SLOPE_MAX || Math.abs(avg) < SLOPE_MIN) return fallback;
    return avg;
  }
  const slopeL = avgSlope(leftEdge, -1);   // 应为正（dx/dy > 0：dx<0, dy<0）
  const slopeR = avgSlope(rightEdge, +1);  // 应为负

  // 顺斜率往上爬，找斜率突变处
  function traceVertex(edge, slope) {
    let yV = yB;
    let xV = xB;
    for (let y = yB - 1; y >= 0; y--) {
      if (edge[y] < 0) break;
      const expectedX = xB + slope * (y - yB);
      if (Math.abs(edge[y] - expectedX) > TRACE_TOL) break;
      yV = y;
      xV = edge[y];
    }
    return { x: xV, y: yV };
  }
  const Lv = slopeL !== null ? traceVertex(leftEdge, slopeL) : { x: xB, y: yB };
  const Rv = slopeR !== null ? traceVertex(rightEdge, slopeR) : { x: xB, y: yB };

  // 强制以 bottom vertex 为对称中心：取左右 reach 平均，避免单侧装饰导致的偏移
  const HW_L = xB - Lv.x;
  const HW_R = Rv.x - xB;
  const HH_L = yB - Lv.y;
  const HH_R = yB - Rv.y;
  let cx = xB;
  let HW = (HW_L + HW_R) / 2;
  let HH = (HH_L + HH_R) / 2;
  let cy = yB - HH;
  let usedFallback = false;

  // 检测失败 fallback：用所有"good"房间的 norm 平均（cy=0.65, hw=0.43, hh=0.26）
  if (HW < 30 || HH < 20) {
    cx = width / 2;
    cy = height * 0.6;
    HW = width * 0.42;
    HH = height * 0.26;
    usedFallback = true;
  }

  return {
    raw: { width, height, Lv, Rv, xB, yB, cx, cy, HW, HH, slopeL, slopeR, usedFallback },
    norm: {
      cx: cx / width,
      cy: cy / height,
      hw: HW / width,
      hh: HH / height,
    },
  };
}

async function main() {
  const out = {};
  for (const id of ROOM_IDS) {
    const r = await detectFloor(id);
    out[id] = r.norm;
    const { width, height, Lv, Rv, xB, yB, cx, cy, HW, HH, slopeL, slopeR, usedFallback } = r.raw;
    const fb = usedFallback ? ' [FALLBACK]' : '';
    console.log(
      `${id.padEnd(13)} png=${width}x${height}  L=(${Lv.x},${Lv.y})  R=(${Rv.x},${Rv.y})  B=(${xB.toFixed(0)},${yB})  c=(${cx.toFixed(0)},${cy.toFixed(0)}) HW=${HW.toFixed(0)} HH=${HH.toFixed(0)}  HW/HH=${(HW/HH).toFixed(2)}  slopes=(${slopeL?.toFixed(2)},${slopeR?.toFixed(2)})${fb}`,
    );
  }
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
  console.log(`\n✓ wrote ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
