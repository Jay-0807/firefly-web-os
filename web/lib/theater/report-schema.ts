// 会议报告 schema + type — 客户端 / 服务端共用,无 server-only 依赖
import { z } from 'zod';

export const ReportSchema = z.object({
  summary: z.string().describe('3-5 sentence Chinese summary'),
  decisions: z.array(z.object({ text: z.string(), agreed: z.boolean() })),
  actionItems: z.array(
    z.object({
      ownerEmployeeId: z.string(),
      description: z.string(),
      deadline: z.string().nullable(),
    }),
  ),
  dissents: z.array(z.object({ byEmployeeId: z.string(), reason: z.string() })),
});

export type ReportData = z.infer<typeof ReportSchema>;
