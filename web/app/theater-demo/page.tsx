'use client';

import dynamic from 'next/dynamic';

const PhaserGame = dynamic(
  () => import('@/components/theater/PhaserGame'),
  { ssr: false },
);

export default function TheaterDemoPage() {
  return (
    <main className="min-h-screen w-full bg-neutral-950 text-neutral-100 flex flex-col items-center justify-center gap-6 p-8">
      <header className="text-center space-y-2">
        <h1 className="text-2xl font-semibold">Theater Demo — Phaser Playground</h1>
        <p className="text-sm text-neutral-400">
          用 <kbd className="px-1.5 py-0.5 bg-neutral-800 rounded border border-neutral-700">W</kbd>
          <kbd className="ml-1 px-1.5 py-0.5 bg-neutral-800 rounded border border-neutral-700">A</kbd>
          <kbd className="ml-1 px-1.5 py-0.5 bg-neutral-800 rounded border border-neutral-700">S</kbd>
          <kbd className="ml-1 px-1.5 py-0.5 bg-neutral-800 rounded border border-neutral-700">D</kbd>{' '}
          操控小人走动 · 不能穿过墙和桌子
        </p>
      </header>

      <PhaserGame />

      <footer className="text-xs text-neutral-500 max-w-[960px]">
        这个演示验证三件事：
        <ol className="list-decimal list-inside mt-1 space-y-0.5">
          <li>LimeZu 16×32 角色 sprite 正确切片，4 方向走路动画正确</li>
          <li>Arcade Physics 静态碰撞盒让小人无法穿透墙和桌子</li>
          <li>Y-sort 深度排序让人物站在桌子前/后的层级关系正确</li>
        </ol>
      </footer>
    </main>
  );
}
