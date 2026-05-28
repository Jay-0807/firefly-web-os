import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/session';
import { subscribe, type AppEvent } from '@/lib/event-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await requireSession();
  const url = new URL(req.url);
  const channels = (url.searchParams.get('channels') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: AppEvent) => {
        controller.enqueue(encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`));
      };

      const unsubscribe = subscribe(session.orgId, channels, send);

      // Initial hello
      controller.enqueue(encoder.encode(`event: hello\ndata: ${JSON.stringify({ orgId: session.orgId })}\n\n`));

      const keepalive = setInterval(() => {
        controller.enqueue(encoder.encode(`:keepalive\n\n`));
      }, 30000);

      // Cleanup on client disconnect
      const abortHandler = () => {
        clearInterval(keepalive);
        unsubscribe();
        controller.close();
      };
      req.signal.addEventListener('abort', abortHandler);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
