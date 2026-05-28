import type { Highlighter, BundledLanguage, BundledTheme } from 'shiki';

// Jobs critique P1 #6 — client-side syntax highlighter for code blocks
// rendered inside streamed AI messages. Uses a lazy singleton so at most
// one highlighter instance exists per tab. Languages are limited to the
// common set the agent actually emits (see rules.md §15.bis).

const LANGS: BundledLanguage[] = [
  'ts',
  'tsx',
  'js',
  'jsx',
  'python',
  'bash',
  'json',
  'md',
  'sql',
];

const THEMES: BundledTheme[] = ['github-light'];

let highlighterPromise: Promise<Highlighter> | null = null;

export async function getHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const { createHighlighter } = await import('shiki');
      return createHighlighter({ themes: THEMES, langs: LANGS });
    })();
  }
  return highlighterPromise;
}

export function isSupportedLang(lang: string): lang is BundledLanguage {
  return (LANGS as string[]).includes(lang);
}

export function normalizeLang(raw: string | undefined): BundledLanguage | 'text' {
  if (!raw) return 'text';
  const l = raw.trim().toLowerCase();
  if (l === 'typescript') return 'ts';
  if (l === 'javascript') return 'js';
  if (l === 'py') return 'python';
  if (l === 'shell' || l === 'sh' || l === 'zsh') return 'bash';
  if (l === 'markdown') return 'md';
  if (isSupportedLang(l)) return l;
  return 'text';
}
