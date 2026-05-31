# Malay (`ms.json`) translation notes

Added 2026-05-31. `ms.json` is a full translation of `en.json` (945 keys, 1:1 parity,
all ICU placeholders preserved). Translation is AI-generated and **good enough to ship**,
but a native Malay speaker should review the term decisions below.

## Terms kept in English on purpose (standard in Malaysian tech writing)
`Firefly` (brand), `A2A` / `A2A Protocol` / `agent-to-agent`, `HITL`, `SOP`, `DAG`,
`RAG`, `SSE`, `JSON`, `markdown`, `base64`, `slug`, `Excel`, `CSV`, `URL`,
`PNG/JPEG/WebP/GIF`, `PDF/DOCX`, `Metadata`, `Status`, `Label`, `Import`.
These render identically in all three locales — leave as-is unless a reviewer objects.

## Decisions worth a native-speaker check
| Source (en) | Malay chosen | Note / alternative |
|---|---|---|
| Agent | **ejen** | Translated throughout. Some MY tech users keep "Agent". Pick one and stay consistent. |
| system prompt | **gesaan sistem** | "gesaan" = prompt. Tech audiences sometimes keep "prompt". |
| Theater | **Teater** ("Teater Firefly") | Feature name — keep as "Theater" if treated as a brand. |
| playbook | **playbook** (kept) | Could be "panduan". Matches how `zh.json` kept it. |
| thread (A2A) | **bebenang** | Standard but literary. "thread" is sometimes kept. |
| Onboarding (workflow example) | **Onboarding pelanggan** | Could be "Permulaan pelanggan". |
| acyclic | **akiklik (tiada kitaran)** | Rare loanword + gloss; simplify if odd. |
| Idle (runtime) | **Terbiar** | Confirm vs "Melahu"/"Sedia". |
| Deadlock Summoning | **Panggilan Kebuntuan** | "Kebuntuan" = deadlock. |
| "Singles Day" example | **11.11** | Localized from US "Singles Day" / CN 双十一 to the term MY e-commerce uses. |

## Grammar note
Malay has no grammatical plural. ICU `plural` blocks keep both `one` and `other`
branches (mirroring `en.json`/`zh.json` structure) but only `other` is ever selected
for the `ms` locale — the `one` branch is dead. This is intentional and safe.

## SEO metadata (localized 2026-06-01)
`app/layout.tsx` now uses async `generateMetadata()` + a `metadata` namespace
(`title`, `description`) per locale, so `<title>` / `<meta description>` follow
the resolved locale. The Malay `metadata.title` ("Firefly · OS AI Kolaboratif")
and `metadata.description` are part of the native-review scope above.

## Out of scope (flagged, not changed)
- **`zh.json` is missing 5 `myAgent.*` keys** that exist in `en.json`
  (`crossAgentLabel`, `crossReadOnlyBannerBody`, `crossPlaceholder`,
  `crossChatEmptyTitle`, `crossChatEmptyBody`). `en.json` is the source of truth;
  `ms.json` has all of them. Backfilling `zh.json` is a separate cleanup.
