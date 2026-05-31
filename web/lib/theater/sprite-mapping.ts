/**
 * Title → characterSpriteId 单一来源。bootstrap/route 和 meeting/route 都用这里,
 * 防止两处 sprite 推断逻辑漂移导致 SSE 事件里的 employeeId 对不上前端 sprite。
 */

export const SPRITE_BY_TITLE: Record<string, string> = {
  CEO: 'ceo',
  Owner: 'ceo',
  总裁: 'ceo',
  创始人: 'ceo',
  COO: 'coo',
  '运营 VP': 'coo',
  运营VP: 'coo',
  运营专员: 'ops',
  产品经理: 'pm',
  设计师: 'designer',
  CTO: 'cto',
  '技术 VP': 'cto',
  技术VP: 'cto',
  工程师: 'engineer',
  营销经理: 'marketer',
  客服主管: 'service',
  物流经理: 'warehouse',
};

const FALLBACK_SPRITES = ['ops', 'pm', 'designer', 'engineer', 'marketer', 'service', 'warehouse'];
export const CEO_TITLE_RE = /CEO|Owner|总裁|创始人/i;
const SPRITE_ORDER = [
  'ceo', 'coo', 'ops', 'pm', 'designer', 'cto', 'engineer', 'marketer', 'service', 'warehouse',
];

export function pickSpriteForTitle(title: string | null, fallbackIdx: number): string {
  if (!title) return FALLBACK_SPRITES[fallbackIdx % FALLBACK_SPRITES.length];
  return SPRITE_BY_TITLE[title] ?? FALLBACK_SPRITES[fallbackIdx % FALLBACK_SPRITES.length];
}

/**
 * 给一组员工分配唯一 sprite —— CEO 优先锁 'ceo',其余按 title 严格匹配,
 * 冲突时换下一个未用 sprite。返回 employeeId → spriteId 的映射。
 *
 * 必须和 bootstrap/route.ts 行为一致(否则 meeting 里按 sprite 选人会选错)。
 */
export function assignSpritesToEmployees<
  T extends { id: string; title: string | null; role?: string | null },
>(empRows: T[]): Map<string, string> {
  const empSpriteMap = new Map<string, string>();
  const usedSprites = new Set<string>();

  const ceoEmp = empRows.find(
    (e) => e.role === 'owner' || CEO_TITLE_RE.test(e.title ?? ''),
  );
  if (ceoEmp) {
    empSpriteMap.set(ceoEmp.id, 'ceo');
    usedSprites.add('ceo');
  }

  empRows.forEach((emp, idx) => {
    if (empSpriteMap.has(emp.id)) return;
    let sprite = pickSpriteForTitle(emp.title, idx);
    if (usedSprites.has(sprite)) {
      sprite = SPRITE_ORDER.find((s) => !usedSprites.has(s)) ?? sprite;
    }
    usedSprites.add(sprite);
    empSpriteMap.set(emp.id, sprite);
  });

  return empSpriteMap;
}
