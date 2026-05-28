// 萤火虫剧场 - 素材生成 prompt 构造器
// 中文注释解释每个 prompt 的设计意图；prompt 本身严格英文

import config from './config.json' with { type: 'json' };

export type CharacterConfig = (typeof config.characters)[number];
export type DepartmentConfig = (typeof config.departments)[number];
export type FixedRoomConfig = (typeof config.fixed_rooms)[number];

/**
 * 角色生成 prompt
 * 结构：[角色独有特征] + [统一萤火虫拟人化风格] + [Q版尾缀]
 * 设计意图：把"萤火虫拟人 + Q版"这套基线和角色特征分离，便于复用
 */
export function buildCharacterPrompt(c: CharacterConfig): string {
  return [c.prompt_specific, config.base_prompt_suffix]
    .map((s) => s.trim())
    .filter(Boolean)
    .join('. ');
}

/**
 * Tileset 生成 prompt（Wang 无缝拼接 16×16）
 * 结构：[部门主题] + [统一暖色基底] + [Wang 拼接要求]
 */
export function buildFloorTilesetPrompt(d: DepartmentConfig | FixedRoomConfig): string {
  return [
    `Wang tileset of seamless top-down floor for a ${d.tileset_theme}.`,
    `Color palette: ${config.tileset_base_palette}.`,
    'Each tile is 16x16 pixels, designed for seamless 4-corner Wang adjacency. No characters, no objects, just floor.',
    'Pixel art style consistent with character sprites: flat colors, subtle shading, no dithering, crisp outlines.',
  ].join(' ');
}

export function buildWallTilesetPrompt(d: DepartmentConfig | FixedRoomConfig): string {
  return [
    `Wang tileset of seamless top-down wall pieces for a ${d.tileset_theme}.`,
    `Color palette: ${config.tileset_base_palette}.`,
    'Each tile is 16x16 pixels, designed for room boundaries with corners and T-junctions. Includes occasional posters or decorations themed to the room purpose.',
    'Pixel art style consistent with character sprites: flat colors, subtle shading, no dithering, crisp outlines.',
  ].join(' ');
}

/**
 * 物件生成 prompt（透明背景）
 * 设计意图：物件名包含部门和功能两段，便于追溯
 */
export function buildObjectPrompt(opts: { departmentTheme: string; objectName: string; size: number }): string {
  const { departmentTheme, objectName, size } = opts;
  const friendlyName = objectName.replace(/_/g, ' ');
  return [
    `Single top-down pixel art object: ${friendlyName}, intended for a ${departmentTheme}.`,
    `Canvas ${size}x${size} pixels, transparent background.`,
    'Item should occupy roughly 80% of canvas height, leaving small margin.',
    'Pixel art style: flat colors with subtle shading, crisp outlines, no dithering.',
    'Compatible visually with anthropomorphic firefly character sprites in same scene.',
  ].join(' ');
}

/**
 * 鞭子光标 prompt
 */
export function buildWhipCursorPrompt(state: 'idle' | 'active'): string {
  const pose =
    state === 'idle'
      ? 'a small leather whip coiled at rest, slightly relaxed grip handle visible'
      : 'a small leather whip mid-snap, handle slightly raised, tail curled like a flick about to strike';
  return [
    `Pixel art cursor icon: ${pose}.`,
    'Canvas 32x32 pixels, transparent background.',
    'Tip of whip near top-left corner so it acts as cursor hot spot.',
    'Crisp outlines, flat colors with subtle shading, retro game cursor style.',
  ].join(' ');
}

/**
 * Animate 配置（不是 prompt，是 PixelLab animate_character 调用参数）
 */
export function buildAnimateParams(characterId: string, action: 'walk' | 'idle') {
  return {
    character_id: characterId,
    action,
    n_frames: 6,
    n_directions: config.generation_settings.character_directions,
  };
}
