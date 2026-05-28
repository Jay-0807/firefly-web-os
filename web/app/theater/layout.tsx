import './theater.css';
import { Toaster } from 'sonner';
import { NotificationBridge } from '@/components/layout/notification-bridge';

export const metadata = {
  title: '萤火虫剧场 — Firefly',
};

export default function TheaterLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster richColors position="top-right" closeButton />
      <NotificationBridge />
    </>
  );
}
