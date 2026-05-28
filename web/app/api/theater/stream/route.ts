import { requireSession } from '@/lib/session';
import { subscribe } from '@/lib/event-bus';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return new Response('Unauthorized', { status: 401 });
  }

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (data: string) => {
        try {
          controller.enqueue(encoder.encode(data));
        } catch {
          // controller closed
        }
      };

      send(`event: connected\ndata: ${JSON.stringify({ orgId: session.orgId, ts: Date.now() })}\n\n`);

      const heartbeat = setInterval(() => {
        send(`event: heartbeat\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
      }, 15000);

      const unsubscribe = subscribe(session.orgId, ['theater', 'employee'], (event) => {
        if (!event.type.startsWith('theater.') && event.type !== 'employee.notification') return;
        // employee.notification 按 toEmployeeId 过滤,只推给目标用户(避免广播打扰其他人)
        if (event.type === 'employee.notification') {
          const toId = (event.data as { toEmployeeId?: string }).toEmployeeId;
          if (toId !== session.employeeId) return;
        }
        send(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
      });

      const cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      req.signal.addEventListener('abort', cleanup);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
