import { eq, and } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { sops } from '@/lib/db/schema';
import { SopEditor } from '@/components/workflows/sop-editor';

export default async function SopEditPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const [sop] = await db
    .select()
    .from(sops)
    .where(and(eq(sops.id, id), eq(sops.orgId, session.orgId)))
    .limit(1);
  if (!sop) notFound();

  return (
    <SopEditor
      sop={{
        id: sop.id,
        name: sop.name,
        description: sop.description,
        version: sop.version,
        status: sop.status,
        graph: sop.graph,
      }}
    />
  );
}
