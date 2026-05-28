#!/usr/bin/env node
// 从 asset-registry.json 下载所有就绪的 tilesets / objects / cursors
// 用法：node scripts/theater/download-assets.mjs

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

const REG = path.resolve('./scripts/theater/asset-registry.json');
const TOKEN = process.env.PIXELLAB_API_KEY;
if (!TOKEN) {
  console.error('PIXELLAB_API_KEY not set in env');
  process.exit(1);
}
const OUT = path.resolve('./public/theater/assets');
const CURSOR_OUT = path.resolve('./public/theater/cursors');

async function downloadFile(url, dest, opts = {}) {
  const headers = opts.skipAuth ? {} : { Authorization: `Bearer ${TOKEN}` };
  const res = await fetch(url, { headers });
  if (!res.ok) {
    console.warn(`  HTTP ${res.status} for ${url}`);
    return false;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const minBytes = opts.minBytes ?? 1024;
  if (buf.length < minBytes) {
    console.warn(`  too small (${buf.length} bytes), skipping ${dest}`);
    return false;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  console.log(`  ✓ ${path.basename(dest)} (${buf.length} bytes)`);
  return true;
}

async function main() {
  const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));

  console.log('Downloading cursors...');
  for (const [name, id] of Object.entries(reg.cursors ?? {})) {
    if (!id) continue;
    await downloadFile(
      `https://api.pixellab.ai/mcp/map-objects/${id}/download`,
      path.join(CURSOR_OUT, `${name}.png`),
      { skipAuth: true, minBytes: 200 },
    );
  }

  console.log('\nDownloading floor tilesets...');
  for (const [name, id] of Object.entries(reg.floor_tilesets ?? {})) {
    if (!id) continue;
    await downloadFile(
      `https://api.pixellab.ai/mcp/tilesets/${id}/image`,
      path.join(OUT, 'tilesets', `${name}_floor.png`),
    );
    await downloadFile(
      `https://api.pixellab.ai/mcp/tilesets/${id}/metadata`,
      path.join(OUT, 'tilesets', `${name}_floor.json`),
    );
  }

  console.log('\nDownloading wall tilesets...');
  for (const [name, id] of Object.entries(reg.wall_tilesets ?? {})) {
    if (!id) continue;
    await downloadFile(
      `https://api.pixellab.ai/mcp/tilesets/${id}/image`,
      path.join(OUT, 'tilesets', `${name}.png`),
    );
    await downloadFile(
      `https://api.pixellab.ai/mcp/tilesets/${id}/metadata`,
      path.join(OUT, 'tilesets', `${name}.json`),
    );
  }

  if (reg.hallway_tileset) {
    console.log('\nDownloading hallway tileset...');
    await downloadFile(
      `https://api.pixellab.ai/mcp/tilesets/${reg.hallway_tileset}/image`,
      path.join(OUT, 'tilesets', `hallway_floor.png`),
    );
    await downloadFile(
      `https://api.pixellab.ai/mcp/tilesets/${reg.hallway_tileset}/metadata`,
      path.join(OUT, 'tilesets', `hallway_floor.json`),
    );
  }

  console.log('\nDownloading room backgrounds (v3)...');
  for (const [name, id] of Object.entries(reg.room_backgrounds ?? {})) {
    if (!id) continue;
    await downloadFile(
      `https://api.pixellab.ai/mcp/map-objects/${id}/download`,
      path.join(OUT, 'backgrounds', `room_${name}.png`),
      { skipAuth: true, minBytes: 200 },
    );
  }

  if (reg.corridor_floor) {
    console.log('\nDownloading corridor floor texture (v3)...');
    await downloadFile(
      `https://api.pixellab.ai/mcp/map-objects/${reg.corridor_floor}/download`,
      path.join(OUT, 'backgrounds', `corridor_floor.png`),
      { skipAuth: true, minBytes: 200 },
    );
  }

  console.log('\nDownloading objects...');
  for (const [name, id] of Object.entries(reg.objects ?? {})) {
    if (!id) continue;
    await downloadFile(
      `https://api.pixellab.ai/mcp/map-objects/${id}/download`,
      path.join(OUT, 'objects', `${name}.png`),
      { skipAuth: true, minBytes: 200 },
    );
  }

  console.log('\n✓ Download pass complete');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
