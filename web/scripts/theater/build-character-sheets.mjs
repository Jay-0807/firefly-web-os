#!/usr/bin/env node
// 萤火虫剧场素材拼接脚本：下载 PixelLab 角色 ZIP → 拆开 → 拼成 Phaser 兼容 sprite sheets
// 输出布局：4 方向（south/north/east/west）× N 帧 = 一行一方向
// walk: 4 × 6 = 24 frames
// idle: 4 × 4 = 16 frames

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const REGISTRY_PATH = path.resolve('./scripts/theater/character-registry.json');
const OUT_ROOT = path.resolve('./public/theater/assets/characters');
const TMP_ROOT = path.resolve('./node_modules/.cache/pixellab-zips');
const TOKEN = process.env.PIXELLAB_API_KEY;
if (!TOKEN) {
  console.error('PIXELLAB_API_KEY not set in env');
  process.exit(1);
}
const BASE = 'https://api.pixellab.ai/mcp/characters';

const FRAME_SIZE = 128; // 兼容 PixelLab Pro 不同角色 canvas（实测 116/120/124）
const ANIMATIONS = [
  { key: 'walk', framesPerDir: 6 },
  { key: 'idle', framesPerDir: 4 },
];
// v3.1: 改为 4 个对角线方向（45° 斜俯视世界）
// 顺序须与 Character.ts 的 DIR_FRAME_OFFSET / OfficeWorldScene createDirectionalAnimations 一致
const DIRECTIONS = ['south-east', 'north-east', 'south-west', 'north-west'];

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

async function downloadZip(charId, dest) {
  const result = spawnSync(
    'curl',
    [
      '-sS',
      '--fail',
      '-L',
      '-o',
      dest,
      `${BASE}/${charId}/download`,
      '-H',
      `Authorization: Bearer ${TOKEN}`,
    ],
    { stdio: 'inherit' },
  );
  if (result.status !== 0) {
    throw new Error(`curl failed for ${charId} (exit ${result.status})`);
  }
}

function unzipTo(zipPath, dest) {
  ensureDir(dest);
  const result = spawnSync('unzip', ['-oq', zipPath, '-d', dest], { stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`unzip failed for ${zipPath} (exit ${result.status})`);
  }
}

function findAnimationDir(extractRoot, anim) {
  // v3.1: 优先选 diagonal 子目录（south-east 等），fallback 到 cardinal（south 等）
  // 新生成的 walk_diag/idle_diag 用 diagonal directions
  const animDir = path.join(extractRoot, 'animations');
  if (!fs.existsSync(animDir)) return null;
  const dirs = fs.readdirSync(animDir);
  const checkSamplePath = (dPath) => {
    // 优先看 south-east（diagonal），否则 south（cardinal fallback）
    const candidates = ['south-east', 'south'];
    for (const sub of candidates) {
      const p = path.join(dPath, sub);
      if (fs.existsSync(p)) {
        return { sub, frames: fs.readdirSync(p).filter((f) => f.endsWith('.png')).length };
      }
    }
    return null;
  };
  const matches = dirs
    .map((d) => {
      const dPath = path.join(animDir, d);
      const sample = checkSamplePath(dPath);
      if (!sample) return null;
      let isAnim = false;
      if (anim === 'walk') {
        isAnim = (d.startsWith('walk') || d.startsWith('walking')) && sample.frames >= 4;
      } else if (anim === 'idle') {
        isAnim = (d.startsWith('breathing-idle') || d.startsWith('animating') || d.includes('idle')) && sample.frames >= 2 && sample.frames <= 6;
      }
      return isAnim ? { dir: d, dPath, isDiagonal: sample.sub === 'south-east', frames: sample.frames } : null;
    })
    .filter(Boolean);
  if (matches.length === 0) return null;
  // 优先 diagonal
  const diag = matches.find((m) => m.isDiagonal);
  return diag ? diag.dPath : matches[0].dPath;
}

async function buildSheet(charId, slug) {
  const tmp = path.join(TMP_ROOT, slug);
  ensureDir(tmp);
  const zipPath = path.join(tmp, 'asset.zip');
  if (!fs.existsSync(zipPath) || fs.statSync(zipPath).size < 1024) {
    console.log(`[${slug}] downloading zip...`);
    await downloadZip(charId, zipPath);
  } else {
    console.log(`[${slug}] cached zip ok`);
  }
  const extractRoot = path.join(tmp, 'extracted');
  fs.rmSync(extractRoot, { recursive: true, force: true });
  unzipTo(zipPath, extractRoot);

  const outDir = path.join(OUT_ROOT, slug);
  ensureDir(outDir);

  for (const dir of DIRECTIONS) {
    const src = path.join(extractRoot, 'rotations', `${dir}.png`);
    const dst = path.join(outDir, `${dir}.png`);
    if (fs.existsSync(src)) fs.copyFileSync(src, dst);
  }

  // 拼 base.png：4 cardinal 方向定格（用 PixelLab Pro 原始 base，保留翅膀+发光）
  // 布局：south / north / east / west，1 行 × 4 列 × 116px
  const baseComposite = [];
  let baseOk = 0;
  for (let i = 0; i < DIRECTIONS.length; i++) {
    const src = path.join(extractRoot, 'rotations', `${DIRECTIONS[i]}.png`);
    if (!fs.existsSync(src)) continue;
    const meta = await sharp(src).metadata();
    const padX = Math.floor((FRAME_SIZE - (meta.width ?? FRAME_SIZE)) / 2);
    const padY = Math.floor((FRAME_SIZE - (meta.height ?? FRAME_SIZE)) / 2);
    baseComposite.push({ input: src, left: i * FRAME_SIZE + Math.max(0, padX), top: Math.max(0, padY) });
    baseOk++;
  }
  if (baseOk > 0) {
    await sharp({
      create: {
        width: DIRECTIONS.length * FRAME_SIZE,
        height: FRAME_SIZE,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite(baseComposite)
      .png()
      .toFile(path.join(outDir, 'base.png'));
    console.log(`[${slug}] base.png (${DIRECTIONS.length * FRAME_SIZE}×${FRAME_SIZE}, ${baseOk}/${DIRECTIONS.length} dirs)`);
  }

  for (const { key, framesPerDir } of ANIMATIONS) {
    const animDir = findAnimationDir(extractRoot, key);
    if (!animDir) {
      console.warn(`[${slug}] missing animation dir for ${key}`);
      continue;
    }
    const sheetWidth = framesPerDir * FRAME_SIZE;
    const sheetHeight = DIRECTIONS.length * FRAME_SIZE;
    const composite = [];
    let okCount = 0;
    for (let dirIdx = 0; dirIdx < DIRECTIONS.length; dirIdx++) {
      const dir = DIRECTIONS[dirIdx];
      const dirPath = path.join(animDir, dir);
      if (!fs.existsSync(dirPath)) {
        console.warn(`[${slug}/${key}/${dir}] dir missing`);
        continue;
      }
      for (let f = 0; f < framesPerDir; f++) {
        const fname = `frame_${String(f).padStart(3, '0')}.png`;
        const fpath = path.join(dirPath, fname);
        if (!fs.existsSync(fpath)) {
          console.warn(`[${slug}/${key}/${dir}] missing frame ${f}`);
          continue;
        }
        const meta = await sharp(fpath).metadata();
        const padX = Math.floor((FRAME_SIZE - (meta.width ?? FRAME_SIZE)) / 2);
        const padY = Math.floor((FRAME_SIZE - (meta.height ?? FRAME_SIZE)) / 2);
        composite.push({
          input: fpath,
          left: f * FRAME_SIZE + Math.max(0, padX),
          top: dirIdx * FRAME_SIZE + Math.max(0, padY),
        });
        okCount++;
      }
    }
    const expected = DIRECTIONS.length * framesPerDir;
    if (okCount === 0) {
      console.warn(`[${slug}/${key}] no frames found, skipping`);
      continue;
    }
    const outPath = path.join(outDir, `${key}.png`);
    await sharp({
      create: {
        width: sheetWidth,
        height: sheetHeight,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite(composite)
      .png()
      .toFile(outPath);
    console.log(`[${slug}] ${key}.png (${sheetWidth}×${sheetHeight}, ${okCount}/${expected} frames)`);
  }
}

async function main() {
  const reg = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  const chars = reg.characters;
  ensureDir(OUT_ROOT);
  ensureDir(TMP_ROOT);

  const slug = process.argv[2];
  const targets = slug ? { [slug]: chars[slug] } : chars;

  for (const [s, id] of Object.entries(targets)) {
    if (!id) {
      console.log(`[${s}] no character_id, skipping`);
      continue;
    }
    try {
      await buildSheet(id, s);
    } catch (err) {
      console.error(`[${s}] failed:`, err.message);
    }
  }

  // 写 manifest
  const manifestPath = path.resolve('./public/theater/manifest.json');
  const manifest = {
    version: 2,
    generatedAt: new Date().toISOString(),
    style_reference_seed: reg.style_reference_seed,
    characters: Object.entries(chars).map(([s, id]) => ({
      id: s,
      character_id: id,
      has_walk: fs.existsSync(path.join(OUT_ROOT, s, 'walk.png')),
      has_idle: fs.existsSync(path.join(OUT_ROOT, s, 'idle.png')),
    })),
    departments: [
      'operations', 'product', 'tech', 'marketing', 'service', 'warehouse',
    ].map((d) => ({ id: d, slug: d, tileset: null, objects: [] })),
    fixed_rooms: [
      { id: 'ceo_office', tileset: null, objects: [] },
      { id: 'meeting_room', tileset: null, objects: [] },
    ],
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`✓ manifest.json written (${manifest.characters.length} chars)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
