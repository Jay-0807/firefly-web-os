import 'server-only';
import { db } from '@/lib/db/client';
import { auditLog } from '@/lib/db/schema';

type ActorType = 'human' | 'agent' | 'system';

export async function logAction(params: {
  orgId: string;
  actorType: ActorType;
  actorId: string;
  action: string;
  resource: string;
  resourceId?: string;
  payload?: unknown;
  ip?: string;
  userAgent?: string;
}) {
  await db.insert(auditLog).values({
    orgId: params.orgId,
    actorType: params.actorType,
    actorId: params.actorId,
    action: params.action,
    resource: params.resource,
    resourceId: params.resourceId,
    payload: params.payload as object | undefined,
    ip: params.ip,
    userAgent: params.userAgent,
  });
}
