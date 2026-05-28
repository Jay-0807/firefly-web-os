import { redirect } from 'next/navigation';
import { Toaster } from 'sonner';
import { getAppSession } from '@/lib/session';
import { AppShell } from '@/components/layout/app-shell';
import { NotificationBridge } from '@/components/layout/notification-bridge';

export default async function AuthedLayout({ children }: { children: React.ReactNode }) {
  const session = await getAppSession();
  if (!session) redirect('/login');

  return (
    <>
      <AppShell session={session}>{children}</AppShell>
      <Toaster richColors position="bottom-right" closeButton />
      <NotificationBridge />
    </>
  );
}
