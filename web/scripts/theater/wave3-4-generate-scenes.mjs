#!/usr/bin/env node
// Wave 3 + Wave 4 异步素材生成脚本（后台跑，不阻塞主对话）
// 用法：node scripts/theater/wave3-4-generate-scenes.mjs
// 依赖：通过 PixelLab REST API（Bearer token 写在 ~/.claude.json）
//
// 当前为占位 stub —— 因为 PixelLab 公开 REST 文档不完整，本脚本提供
// 一个清单 + 调用模板，开发者后续可补全 endpoint 与 body schema 后启用。
// 在 M0-M5 阶段，剧场用 MapBuilder.ts 的占位色块渲染，**完全可演示**。
// 下面的产物清单与 docs/plans/2026-04-25-firefly-theater-design.md §5 对齐。

import fs from 'node:fs';
import path from 'node:path';

const TILESETS = [
  { id: 'ceo_office_floor', upper: 'warm wood plank floor for an executive CEO office, polished mahogany tones', lower: 'darker wood border tile' },
  { id: 'ceo_office_wall',  upper: 'orange-toned office wall with crown molding, trophy displays', lower: 'wood baseboard' },
  { id: 'meeting_floor',    upper: 'professional meeting room carpet, navy with subtle pattern', lower: 'darker carpet edge' },
  { id: 'meeting_wall',     upper: 'meeting room wall with whiteboard and projector accents', lower: 'cream wallpaper' },
  { id: 'operations_floor', upper: 'cool blue tech floor for operations command room', lower: 'gray border' },
  { id: 'operations_wall',  upper: 'monitor data wall with KPI screens', lower: 'dark blue paint' },
  { id: 'product_floor',    upper: 'warm wood floor for product design studio', lower: 'darker wood' },
  { id: 'product_wall',     upper: 'sticky note wall with paper prototypes', lower: 'cream wallpaper' },
  { id: 'tech_floor',       upper: 'dark moody tech floor with subtle hex pattern', lower: 'black border tile' },
  { id: 'tech_wall',        upper: 'server rack poster wall with neon highlights', lower: 'matte black' },
  { id: 'marketing_floor',  upper: 'warm marketing studio floor', lower: 'reddish border' },
  { id: 'marketing_wall',   upper: 'campaign poster wall with mood boards', lower: 'cream wallpaper' },
  { id: 'service_floor',    upper: 'soft beige customer service carpet', lower: 'darker carpet edge' },
  { id: 'service_wall',     upper: 'satisfaction smiley posters wall', lower: 'pale yellow paint' },
  { id: 'warehouse_floor',  upper: 'industrial concrete warehouse floor with safety lines', lower: 'painted gray border' },
  { id: 'warehouse_wall',   upper: 'warehouse storage shelves wall', lower: 'galvanized metal' },
];

const OBJECTS = [
  // CEO 办公室
  { id: 'mahogany_desk', size: [96, 64], view: 'high top-down', desc: 'ornate mahogany executive desk with leather inlay top, top-down view' },
  { id: 'leather_sofa', size: [96, 48], view: 'high top-down', desc: 'cognac leather two-seat sofa, top-down view' },
  { id: 'trophy_case', size: [64, 96], view: 'high top-down', desc: 'glass trophy display case with golden cups inside, top-down view' },
  { id: 'tall_bookshelf', size: [48, 96], view: 'high top-down', desc: 'tall wooden bookshelf with colorful books, top-down view' },
  { id: 'executive_chair', size: [48, 48], view: 'high top-down', desc: 'high-back leather executive office chair, top-down view' },
  { id: 'decorative_globe', size: [32, 32], view: 'high top-down', desc: 'antique decorative globe on a wooden stand, top-down view' },
  // 会议室
  { id: 'long_conference_table', size: [192, 48], view: 'high top-down', desc: 'long polished wooden conference table for 10 people, top-down view' },
  { id: 'ergonomic_meeting_chair', size: [32, 32], view: 'high top-down', desc: 'modern ergonomic meeting chair, top-down view' },
  { id: 'whiteboard', size: [96, 32], view: 'high top-down', desc: 'wall-mounted whiteboard with marker tray, top-down view' },
  { id: 'projector_screen', size: [96, 32], view: 'high top-down', desc: 'pulled-down projector screen, top-down view' },
  { id: 'water_pitcher_set', size: [32, 32], view: 'high top-down', desc: 'glass water pitcher with two glasses on a tray, top-down view' },
  { id: 'wall_clock', size: [32, 32], view: 'high top-down', desc: 'modern circular wall clock, top-down view' },
  // 运营
  { id: 'dual_monitor_desk', size: [96, 64], view: 'high top-down', desc: 'modern desk with two monitors showing business charts, top-down view' },
  { id: 'kanban_board', size: [96, 48], view: 'high top-down', desc: 'kanban board with colorful sticky notes, top-down view' },
  { id: 'kpi_screen_wall', size: [128, 48], view: 'high top-down', desc: 'wall-mounted KPI dashboard screen, top-down view' },
  { id: 'data_flowchart_frame', size: [64, 64], view: 'high top-down', desc: 'framed business flowchart on wall, top-down view' },
  // 产品
  { id: 'sketch_table', size: [96, 64], view: 'high top-down', desc: 'design sketch table with paper drawings and pencils, top-down view' },
  { id: 'sticky_note_wall', size: [96, 64], view: 'high top-down', desc: 'cork wall covered with colorful sticky notes, top-down view' },
  { id: 'paper_prototype_stack', size: [48, 48], view: 'high top-down', desc: 'stack of paper prototype mockups, top-down view' },
  { id: 'designer_desk_lamp', size: [32, 32], view: 'high top-down', desc: 'flexible designer desk lamp with warm light, top-down view' },
  // 技术
  { id: 'dual_ultrawide_setup', size: [96, 64], view: 'high top-down', desc: 'gaming-style desk with dual ultrawide monitors and RGB keyboard, top-down view' },
  { id: 'mechanical_keyboard', size: [48, 32], view: 'high top-down', desc: 'mechanical keyboard with colorful keycaps, top-down view' },
  { id: 'server_rack_poster', size: [64, 96], view: 'high top-down', desc: 'framed server rack diagram poster on wall, top-down view' },
  { id: 'snack_corner_shelf', size: [64, 48], view: 'high top-down', desc: 'small shelf with energy drinks and snacks, top-down view' },
  // 营销
  { id: 'mood_board', size: [96, 64], view: 'high top-down', desc: 'creative mood board with magazine clippings, top-down view' },
  { id: 'campaign_poster_wall', size: [128, 64], view: 'high top-down', desc: 'wall covered in advertising campaign posters, top-down view' },
  { id: 'ring_light', size: [48, 48], view: 'high top-down', desc: 'photography ring light on a stand, top-down view' },
  { id: 'product_display_shelf', size: [96, 48], view: 'high top-down', desc: 'product sample display shelf with various boxes, top-down view' },
  // 客服
  { id: 'call_screen', size: [64, 48], view: 'high top-down', desc: 'customer service call screen on a desk, top-down view' },
  { id: 'headset_stand', size: [32, 32], view: 'high top-down', desc: 'headset on a stand, top-down view' },
  { id: 'smiley_wall_poster', size: [96, 48], view: 'high top-down', desc: 'wall poster with rows of smiley face emoji, top-down view' },
  { id: 'empathy_mirror', size: [48, 32], view: 'high top-down', desc: 'small training mirror on a stand, top-down view' },
  // 仓储
  { id: 'cardboard_box_stack', size: [64, 64], view: 'high top-down', desc: 'stack of cardboard shipping boxes, top-down view' },
  { id: 'packaging_station', size: [96, 64], view: 'high top-down', desc: 'packaging station with tape dispenser and bubble wrap, top-down view' },
  { id: 'warehouse_shelf', size: [128, 48], view: 'high top-down', desc: 'warehouse storage shelf with inventory labels, top-down view' },
  { id: 'electric_forklift', size: [64, 96], view: 'high top-down', desc: 'small electric forklift, top-down view' },
];

const CURSORS = [
  { id: 'whip-idle', size: [32, 32], desc: 'pixel art cursor: small leather whip coiled at rest, transparent background, tip near top-left' },
  { id: 'whip-active', size: [32, 32], desc: 'pixel art cursor: small leather whip mid-snap with raised handle, transparent background, tip near top-left' },
];

function main() {
  const outDir = path.resolve('./public/theater');
  const planFile = path.join(outDir, 'wave3-4-plan.json');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    planFile,
    JSON.stringify({ tilesets: TILESETS, objects: OBJECTS, cursors: CURSORS }, null, 2),
  );
  console.log(`✓ Wave 3/4 plan exported to ${planFile}`);
  console.log('  Tilesets: ' + TILESETS.length);
  console.log('  Objects:  ' + OBJECTS.length);
  console.log('  Cursors:  ' + CURSORS.length);
  console.log('');
  console.log('To generate via PixelLab MCP, run from a Claude Code session:');
  console.log('  for each tileset → mcp__pixellab__create_topdown_tileset');
  console.log('  for each object   → mcp__pixellab__create_map_object');
  console.log('  for each cursor   → mcp__pixellab__create_map_object');
  console.log('Or implement REST batch via @pixellab-code/pixellab when API docs available.');
}

main();
