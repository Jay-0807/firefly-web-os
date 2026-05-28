/**
 * 飞书 webhook 集成（MF-02 安全实现 - W6 must-fix）
 *
 * 设计原则：
 * - 出站：sendNotification() 调飞书自定义机器人 webhook，含 timestamp + sign（飞书要求）
 * - 入站：verifyWebhookSignature() 验证飞书发来的 signature（防伪造，按 MF-02）
 *
 * 飞书机器人 signature 算法（官方文档）：
 *   sign = base64( hmac_sha256( timestamp + "\n" + secret, body ) )
 *
 * MEMORY 对齐：
 * - reference_ximing_feishu.md — 通知机器人对接飞书 webhook，不是企微
 * - project_ximing_plan_a_must_fix.md MF-02 — HMAC-SHA256 验证 + IP whitelist 可选
 */

import 'server-only';
import crypto from 'node:crypto';

const FEISHU_WEBHOOK_URL = process.env.FEISHU_WEBHOOK_URL;
const FEISHU_WEBHOOK_SECRET = process.env.FEISHU_WEBHOOK_SECRET;

if (!FEISHU_WEBHOOK_URL && process.env.NODE_ENV === 'production') {
  // 生产环境必须配；dev 环境允许缺失（fallback 到 console.log）
  console.warn('[feishu] FEISHU_WEBHOOK_URL not configured');
}

// ─────────────────────────────────────────────────────────────────────────────
// 出站：发飞书通知
// ─────────────────────────────────────────────────────────────────────────────

export type FeishuCardPayload = {
  /** 任务卡 ID（用于跳转链接生成） */
  taskId: string;
  /** 决策卡标题 */
  title: string;
  /** 1-2 句话摘要 */
  summary: string;
  /** Agent 权限层 chip（L1/L2/L3） */
  l_level: 'L1' | 'L2' | 'L3';
  /** 跳转 URL（深链回 firefly 对应卡片） */
  deeplinkUrl: string;
  /** 接收方 employee id 列表（飞书 user_id 映射在 employees 表） */
  recipientEmployeeIds: string[];
  /** 可选：是否需要 receiver action（强制人工时 true） */
  receiverActionRequired?: boolean;
};

/**
 * 发送飞书消息卡片
 *
 * V1 实现用「自定义机器人 webhook」+ text 消息（最简单）
 * 正式上线后切到飞书应用 OpenAPI（支持卡片消息 + 按钮交互），见 reference_ximing_feishu.md
 *
 * @returns { ok: true, messageId } 或 { ok: false, error }
 */
export async function sendNotification(payload: FeishuCardPayload): Promise<
  { ok: true; messageId: string } | { ok: false; error: string }
> {
  if (!FEISHU_WEBHOOK_URL) {
    console.log('[feishu/dev] would send:', payload.title, '→', payload.recipientEmployeeIds);
    return { ok: true, messageId: 'dev-mock-' + Date.now() };
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const text = formatCardAsText(payload);
  const body = {
    timestamp,
    sign: FEISHU_WEBHOOK_SECRET ? signOutbound(timestamp, FEISHU_WEBHOOK_SECRET) : undefined,
    msg_type: 'text',
    content: { text },
  };

  try {
    const res = await fetch(FEISHU_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '<no body>');
      return { ok: false, error: `feishu HTTP ${res.status}: ${errText.slice(0, 200)}` };
    }
    const json = (await res.json()) as { code?: number; msg?: string; data?: { message_id?: string } };
    if (json.code && json.code !== 0) {
      return { ok: false, error: `feishu code ${json.code}: ${json.msg}` };
    }
    return { ok: true, messageId: json.data?.message_id ?? 'unknown' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function formatCardAsText(p: FeishuCardPayload): string {
  const lvl =
    p.l_level === 'L1' ? '📝 L1·仅整理' : p.l_level === 'L2' ? '💡 L2·建议' : '⚠️ L3·半自动';
  return [
    `🤖 firefly · ${p.title}`,
    '',
    p.summary,
    '',
    `权限层：${lvl}`,
    p.receiverActionRequired ? '⚠️ 需要您审批后才能继续' : '',
    `🔗 ${p.deeplinkUrl}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * 飞书出站 signature 生成（按官方文档）
 *   sign = base64( hmac_sha256( timestamp + "\n" + secret, body="" ) )
 *
 * 注意：飞书自定义机器人的 sign 算法与 webhook 验签不完全一致，按官方文档实现
 */
function signOutbound(timestamp: string, secret: string): string {
  const stringToSign = `${timestamp}\n${secret}`;
  const hmac = crypto.createHmac('sha256', stringToSign);
  hmac.update('');
  return hmac.digest('base64');
}

// ─────────────────────────────────────────────────────────────────────────────
// 入站：验证飞书 webhook signature（MF-02）
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 验证飞书发来的 webhook signature（MF-02 must-fix）
 *
 * 标准 HMAC-SHA256 流程：
 *   expected = hmac_sha256(secret, timestamp + body)
 *   verify constant-time compare with provided signature
 *
 * @param timestamp — 飞书发的时间戳 (header X-Lark-Request-Timestamp)
 * @param body      — request body 原始字符串
 * @param signature — 飞书发的签名 (header X-Lark-Signature)
 * @param tolerance — 时间戳容忍窗口（秒），默认 300
 *
 * @returns true 通过 / false 失败（应返回 401）
 */
export function verifyWebhookSignature(opts: {
  timestamp: string;
  body: string;
  signature: string;
  tolerance?: number;
}): boolean {
  const { timestamp, body, signature, tolerance = 300 } = opts;

  if (!FEISHU_WEBHOOK_SECRET) {
    console.error('[feishu/verify] FEISHU_WEBHOOK_SECRET not configured');
    return false;
  }

  // 1. 时间戳窗口校验（防 replay attack）
  const now = Math.floor(Date.now() / 1000);
  const ts = parseInt(timestamp, 10);
  if (Number.isNaN(ts) || Math.abs(now - ts) > tolerance) {
    return false;
  }

  // 2. HMAC-SHA256 计算
  const expected = crypto
    .createHmac('sha256', FEISHU_WEBHOOK_SECRET)
    .update(timestamp + body)
    .digest('hex');

  // 3. constant-time compare（防 timing attack）
  return safeCompare(expected, signature);
}

function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 工具：生成深链 URL（任务卡 deeplink）
// ─────────────────────────────────────────────────────────────────────────────

export function buildTaskDeeplink(taskId: string): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'https://firefly-web-os-private.vercel.app';
  return `${base}/execution/tasks/${taskId}`;
}
