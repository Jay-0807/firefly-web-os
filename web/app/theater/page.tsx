'use client';

import dynamic from 'next/dynamic';
import { Shell } from '@/components/theater/Shell';
import { useEffect } from 'react';
import { useTheaterStore } from '@/lib/theater/store';
import { startTheaterSSE, stopTheaterSSE } from '@/lib/theater/sse-client';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api-client';

const PhaserGame = dynamic(() => import('@/components/theater/PhaserGame'), { ssr: false });

const TaskPanel = dynamic(() => import('@/components/theater/TaskPanel').then((m) => m.TaskPanel), { ssr: false });
const ConversationPanel = dynamic(
  () => import('@/components/theater/ConversationPanel').then((m) => m.ConversationPanel),
  { ssr: false },
);
const DialogueBox = dynamic(() => import('@/components/theater/DialogueBox').then((m) => m.DialogueBox), {
  ssr: false,
});
const NudgeBanner = dynamic(
  () => import('@/components/theater/NudgeBanner').then((m) => m.NudgeBanner),
  { ssr: false },
);
const MeetingTopicBar = dynamic(
  () => import('@/components/theater/MeetingTopicBar').then((m) => m.MeetingTopicBar),
  { ssr: false },
);
const MeetingTranscriptBar = dynamic(
  () => import('@/components/theater/MeetingTranscriptBar').then((m) => m.MeetingTranscriptBar),
  { ssr: false },
);
const DecisionCard = dynamic(
  () => import('@/components/theater/DecisionCard').then((m) => m.DecisionCard),
  { ssr: false },
);
const PrecedentMatchedCard = dynamic(
  () => import('@/components/theater/PrecedentMatchedCard').then((m) => m.PrecedentMatchedCard),
  { ssr: false },
);
const RoiHud = dynamic(() => import('@/components/theater/RoiHud').then((m) => m.RoiHud), {
  ssr: false,
});
const PrecedentDetailModal = dynamic(
  () => import('@/components/theater/PrecedentDetailModal').then((m) => m.PrecedentDetailModal),
  { ssr: false },
);

export default function TheaterPage() {
  // 'use client' file: useTranslations is fine but unused root-side here
  void useTranslations('theater');
  const setBootstrap = useTheaterStore((s) => s.setBootstrap);
  const setBootstrapError = useTheaterStore((s) => s.setBootstrapError);
  const bootstrapped = useTheaterStore((s) => s.bootstrapped);

  useEffect(() => {
    startTheaterSSE();
    return () => stopTheaterSSE();
  }, []);

  useEffect(() => {
    let cancelled = false;
    import('@/lib/theater/bus').then(({ getTheaterBus }) => {
      if (cancelled) return;
      const bus = getTheaterBus();
      const offWhip = bus.on('whip:click', async ({ targetEmployeeId }) => {
        const st = useTheaterStore.getState();
        const fromId = st.viewer?.employeeId ?? '';
        const toName = st.employees[targetEmployeeId]?.name ?? '员工';
        const isSelf = targetEmployeeId === fromId;

        // 光标 3 帧动画(60ms × 3 = 180ms):windup → mid → crack → 还原 idle
        const root = document.querySelector('.theater-root');
        if (root) {
          const cleanup = () => {
            root.classList.remove('whip-strike-1', 'whip-strike-2', 'whip-strike-3');
          };
          cleanup();
          root.classList.add('whip-strike-1');
          setTimeout(() => {
            cleanup();
            root.classList.add('whip-strike-2');
          }, 60);
          setTimeout(() => {
            cleanup();
            root.classList.add('whip-strike-3');
          }, 120);
          setTimeout(cleanup, 180);
        }

        // 自抽梗:随机一条
        const SELF_JOKES = [
          '你鞭策了自己——卷王从我做起 ✨',
          '你对自己进行了灵魂鞭策——完美闭环管理',
          '你抽了自己一鞭——醒醒,任务还没完!',
          '你鞭策了自己——真•打工人楷模',
          '你鞭策了自己——996 从老板做起',
          '你鞭策了自己——自我管理大师 +1',
        ];
        const text = isSelf
          ? SELF_JOKES[Math.floor(Math.random() * SELF_JOKES.length)]
          : `你鞭策了 ${toName},让他加快工作`;

        st.pushNudge({
          id: `nudge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fromEmployeeId: fromId,
          toEmployeeId: targetEmployeeId,
          text,
          ts: new Date().toISOString(),
        });
        await api
          .post('/api/theater/nudge', {
            toEmployeeId: targetEmployeeId,
            messagePreset: 'gentle',
          })
          .catch(() => {});
      });
      const offDialogue = bus.on('dialogue:open', ({ partnerEmployeeId }) => {
        useTheaterStore.getState().openDialogue(partnerEmployeeId);
      });
      return () => {
        offWhip();
        offDialogue();
      };
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (bootstrapped) return;
    let aborted = false;
    api
      .get('/api/theater/bootstrap')
      .then((data) => {
        if (aborted) return;
        setBootstrap(data as Parameters<typeof setBootstrap>[0]);
      })
      .catch(() => {
        if (!aborted) setBootstrapError('初始化失败');
      });
    return () => {
      aborted = true;
    };
  }, [bootstrapped, setBootstrap, setBootstrapError]);

  // M1 v4.11:决策先例独立 effect(只 mount 拉一次)。
  // 不能塞进 bootstrap effect:bootstrap 先完成 → bootstrapped 变 true →
  // effect cleanup 把 aborted=true → precedents 晚一步回来被 aborted 跳过 → 永远显示 0。
  useEffect(() => {
    let aborted = false;
    api
      .get('/api/theater/precedents?limit=10')
      .then((data) => {
        if (aborted) return;
        const ps = (data as { id: string; question: string; chosenOption: { label: string; text: string }; decidedByName: string; decidedAt: string }[]) ?? [];
        useTheaterStore.getState().setPrecedents(ps);
      })
      .catch(() => {
        // 决策先例拉失败不阻塞 theater 显示
      });
    return () => {
      aborted = true;
    };
  }, []);

  return (
    <>
      <Shell
        left={<TaskPanel />}
        center={<PhaserGame />}
        right={<ConversationPanel />}
        bottomOverlay={
          <>
            <NudgeBanner />
            <MeetingTranscriptBar />
            <DialogueBox />
            <MeetingTopicBar />
            <DecisionCard />
            <PrecedentMatchedCard />
            <RoiHud />
            <PrecedentDetailModal />
          </>
        }
      />
    </>
  );
}
