/**
 * Theater 议题模板库 — 给 MeetingTopicBar 的快选 chip 和 meeting-runner 的编排器使用。
 *
 * - participantSpriteIds: 必须参会的角色 sprite id 列表(meeting/route 会按 sprite 选员工)
 * - convergenceHints: moderator agent 看到这些信号就置 converged=true
 */
import { z } from 'zod';

export const TopicTemplateSchema = z.object({
  id: z.string(),
  title: z.string(),
  initialQuestion: z.string(),
  participantSpriteIds: z.array(z.string()).min(2).max(8),
  expectedDecisions: z.array(z.string()),
  convergenceHints: z.array(z.string()),
  maxRounds: z.number().int().min(2).max(10),
});

export type TopicTemplate = z.infer<typeof TopicTemplateSchema>;

export const TOPIC_TEMPLATES: TopicTemplate[] = [
  {
    id: '618-launch',
    title: '618 大促新品上线策略',
    initialQuestion:
      '我们要在 618 大促主推一款新品,目标 500 万 GMV。需要确定:主推品类 / 投放预算 / 备货量 / 客服扩容方案 / 技术压测。每个负责人说说你那边的判断和需要的支持。',
    participantSpriteIds: ['ceo', 'marketer', 'pm', 'ops', 'cto', 'warehouse', 'service'],
    expectedDecisions: [
      '主推品类与定价区间',
      '投放总预算与渠道分配',
      '备货量与爆仓预案',
      '客服扩容方案',
    ],
    convergenceHints: ['CEO 拍板', '已分配 owner 与 deadline', '所有部门已表态支持'],
    maxRounds: 8,
  },
  {
    id: 'customer-complaint',
    title: '客诉激增升级处置',
    initialQuestion:
      '最近一周客诉量翻倍,主要集中在发货延迟和商品描述不符。客服已经扛不住了。我们要在 48 小时内拿出处置方案 —— 短期止血 + 中长期根因修复。',
    participantSpriteIds: ['ceo', 'service', 'warehouse', 'ops', 'pm'],
    expectedDecisions: [
      '当周补偿方案(代金券/退款)',
      '发货时效短期改善动作',
      '商详页文案/图片核查 owner',
      '根因复盘机制',
    ],
    convergenceHints: ['短期止血方案确定', '根因 owner 已认领'],
    maxRounds: 6,
  },
  {
    id: 'inventory-shortage',
    title: '爆款断货应急',
    initialQuestion:
      '主推爆款今天突然断货,但营销侧的投放还在跑、用户进来下单都失败。仓库说补货要 5 天。我们怎么办?',
    participantSpriteIds: ['ceo', 'warehouse', 'marketer', 'ops', 'service'],
    expectedDecisions: [
      '是否暂停或减投',
      '替代品引导方案',
      '已下单用户的安抚动作',
      '加急补货可行性',
    ],
    convergenceHints: ['投放策略已调整', '替代品/补货方案已确定'],
    maxRounds: 6,
  },
  {
    id: 'weekly-standup',
    title: '本周经营周会',
    initialQuestion:
      '本周经营周会。各部门快速过一下:本周关键数据、最大风险、需要其他部门支持的事项。CEO 最后会拍板下周重点。',
    participantSpriteIds: ['ceo', 'coo', 'marketer', 'pm', 'cto', 'warehouse', 'service'],
    expectedDecisions: ['下周公司级重点 1-2 项', '跨部门协作事项 owner'],
    convergenceHints: ['CEO 已点出下周重点', '所有部门已陈述完'],
    maxRounds: 7,
  },
];

export function getTopicTemplate(id: string): TopicTemplate | null {
  return TOPIC_TEMPLATES.find((t) => t.id === id) ?? null;
}
