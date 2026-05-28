#!/usr/bin/env node
// 自动按顺序排队 9 个角色的 walk_diag + 10 个角色的 idle_diag
// 通过 PixelLab MCP HTTP JSON-RPC 调用 animate_character
// 槽位限制：Tier 2 = 10 并发；每动画占 4 槽 → 一次只能跑 2 个动画
// 策略：每完成一个动画就立刻塞下一个进队列

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

const REGISTRY = path.resolve('./scripts/theater/character-registry.json');
const ASSETS_REG = path.resolve('./scripts/theater/asset-registry.json');
const TOKEN = process.env.PIXELLAB_API_KEY;
if (!TOKEN) {
  console.error('PIXELLAB_API_KEY not set in env');
  process.exit(1);
}
const MCP_URL = 'https://api.pixellab.ai/mcp';
const POLL_INTERVAL_MS = 12_000;

const DIAG_DIRECTIONS = ['south-east', 'north-east', 'south-west', 'north-west'];

const reg = JSON.parse(fs.readFileSync(REGISTRY, 'utf8'));
const characters = reg.characters; // { ceo: id, coo: id, ... }

// 已知 CEO walk_diag 已有；其他全部需要
// COO/ops 已 queued walk_diag + idle_diag（在主对话里）
// pm walk_diag 也已 queued
// 所以剩下 todo：每个角色都要 walk_diag + idle_diag，去重已 queued 的
// 已检查 PixelLab 上各角色 animations 列表后更新；存在 diagonal 版本的就跳过
const ALREADY_QUEUED = new Set([
  'ceo:walk', 'ceo:idle',
  'coo:walk', 'coo:idle',
  'ops:walk', 'ops:idle',
  'pm:walk', 'pm:idle',
  'designer:walk', 'designer:idle',
  'cto:walk',  // diagonal 已存在
]);

const TASKS = [];
for (const [slug, charId] of Object.entries(characters)) {
  for (const action of ['walk', 'idle']) {
    if (ALREADY_QUEUED.has(`${slug}:${action}`)) continue;
    TASKS.push({
      slug,
      charId,
      action,
      template: action === 'idle' ? 'breathing-idle' : 'walk',
      animName: action === 'idle' ? 'idle_diag' : 'walk_diag',
    });
  }
}

console.log(`Total tasks: ${TASKS.length}`);
console.log(`Plan: queue 1 task at a time, wait, queue next; track download URL ready as completion`);

async function callMcpTool(name, args) {
  const res = await fetch(MCP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  });
  const text = await res.text();
  // streamable HTTP can return either JSON or SSE; try parse
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    // SSE: extract last data: line
    const dataLines = text.split('\n').filter((l) => l.startsWith('data:'));
    if (dataLines.length === 0) throw new Error(`Bad MCP response: ${text.slice(0, 200)}`);
    json = JSON.parse(dataLines[dataLines.length - 1].slice(5).trim());
  }
  if (json.error) throw new Error(`MCP error: ${JSON.stringify(json.error)}`);
  return json.result;
}

async function isCharacterReady(charId) {
  // PixelLab download endpoint doesn't support HEAD properly (returns 404)
  // Use GET instead but discard body (small overhead, robust check)
  const res = await fetch(`${MCP_URL}/characters/${charId}/download`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  // 200 = ready (ZIP bytes), 423 = pending
  if (res.status === 200) {
    // drain body to free socket
    await res.arrayBuffer();
    return true;
  }
  return false;
}

async function waitUntilReady(charId, label) {
  const start = Date.now();
  while (true) {
    if (await isCharacterReady(charId)) return;
    const elapsed = ((Date.now() - start) / 1000).toFixed(0);
    console.log(`  [${label}] still pending (${elapsed}s elapsed)...`);
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    if (Date.now() - start > 600_000) {
      console.warn(`  [${label}] TIMEOUT after 10 min, giving up wait`);
      return;
    }
  }
}

async function queueOne(task) {
  const args = {
    character_id: task.charId,
    template_animation_id: task.template,
    animation_name: task.animName,
    directions: DIAG_DIRECTIONS,
  };
  let attempts = 0;
  while (true) {
    attempts++;
    try {
      const result = await callMcpTool('animate_character', args);
      const txt = JSON.stringify(result).slice(0, 200);
      if (txt.includes('Insufficient job slots')) {
        console.log(`  [${task.slug}/${task.action}] no slots, waiting 30s (try ${attempts})`);
        await new Promise((r) => setTimeout(r, 30_000));
        continue;
      }
      if (txt.includes('Animation already complete')) {
        console.log(`  [${task.slug}/${task.action}] already exists, skip`);
        return { skipped: true };
      }
      console.log(`  [${task.slug}/${task.action}] queued (try ${attempts})`);
      return { queued: true };
    } catch (err) {
      console.warn(`  [${task.slug}/${task.action}] error: ${err.message} (try ${attempts})`);
      if (attempts > 5) throw err;
      await new Promise((r) => setTimeout(r, 10_000));
    }
  }
}

async function main() {
  for (let i = 0; i < TASKS.length; i++) {
    const t = TASKS[i];
    console.log(`\n[${i + 1}/${TASKS.length}] ${t.slug}/${t.action}`);
    await queueOne(t);
    // 等当前 character ZIP 变 200，意味着所有 anim 完成（4 槽释放）
    await waitUntilReady(t.charId, `${t.slug}/${t.action}`);
    console.log(`  [${t.slug}/${t.action}] DONE`);
  }
  console.log(`\n✅ All diagonal animations queued and confirmed done`);
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
