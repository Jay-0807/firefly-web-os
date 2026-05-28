# Changelog

## 2026-05-28 — Public release on GitHub

仓库以 public 形式公开到 [github.com/Jay-0807/firefly-web-os](https://github.com/Jay-0807/firefly-web-os)。原私有镜像 `firefly-web-os-private` 继续保留作为开发主仓。代码、文档（README / docs / iteration-vault）、Hackathon 资产（assets）一并对外开放。

## 2026-05-19 — Project rename + scope refinement

### What changed

| Field | Old | New |
|---|---|---|
| Internal codename | `OrgNeuralMesh` | `E-Commerce-MultiHuman-MultiAgent-OS` |
| NPM package name | `org-neural-mesh` | `e-commerce-multihuman-multiagent-os` |
| Brand name (UI) | `Firefly` / `萤火虫` | (unchanged) |
| Target customer | 20-200 人 AI-native 软件/咨询/媒体公司 | 20-200 人头部外贸和国内电商公司组织协同 AI 转型 |

### Files modified

**Content + identity**
- `web/package.json` — `name` field
- `README.md`, `web/README.md`, `docs/design/design-system.md` — codename references + target customer text
- `web/app/api/dashboard/stats/route.ts`, `web/components/dashboard/sparkline.tsx`, `web/app/api/org/import/commit/route.ts` — comment-only references to `docs/plans/2026-04-24-org-neural-mesh-*.md`
- `web/i18n/messages/{zh,en}.json` `subtitle` — UI-facing positioning (外贸/电商)
- `docs/plans/2026-04-25-firefly-theater-{plan,index,ideation,design}.md` — cross-platform references to parent project codename

**Renamed (git mv, history preserved)**
- `docs/plans/2026-04-24-org-neural-mesh-*.md` × 10 → `docs/plans/2026-04-24-e-commerce-mhma-os-*.md` (filename uses abbreviation `mhma-os` to avoid 80+ char filenames; file content uses full new codename)
- `docs/pipeline/state-org-neural-mesh.yaml` → `docs/pipeline/state-e-commerce-mhma-os.yaml`

### Intentionally NOT changed

**Runtime artifact (would break production)**
- `web/lib/inngest/client.ts:64` — Inngest app id remains `'org-neural-mesh'`. Renaming this would register a new app on Inngest Cloud and orphan the existing `task-review` / `theater-meeting` / `theater-overload` function executions. If we ever rename it, do it in a coordinated cutover PR with proper Inngest dashboard migration.

**Behavior change (out of scope for a rename commit)**
- `web/lib/ai/skill-matcher.ts:79`, `web/lib/ai/prompt-generator.ts:79`, `web/scripts/verify-{skill,prompt}-init.ts` — LLM system prompts reference "AI-native company". Changing LLM behavior needs its own PR + regression test, not a string substitution.

**Historical snapshots (immutable time-locked records)**
- `docs/delivery/2026-04-24-m0-m3.md` — M0-M3 delivery report
- `docs/pitch/2026-04-25-investor-pitch.md` — investor pitch deck
- `docs/critique/dashboard.md` — Steve-Jobs-perspective critique reports
- `docs/plans/2026-04-24-polish-plan.md` — completed polish workflow scheduler
- `docs/pipeline/{state.yaml,resume-plan.md}` — pipeline state files
- `docs/product/PRD.md` — v0.1 product spec
- `docs/plans/2026-04-24-e-commerce-mhma-os-ideation.md` line 172 "AI-native 公司" in market table — pinned snapshot of M0-M3 era positioning
- `iteration-vault/00-codebase-audit.md`, `iteration-vault/01-cleanup-log-2026-05-19.md` — codebase audit + cleanup logs as of the time of writing
- All commit messages prior to this entry — git history is immutable

### Notes for new team members

- The new codename + package name go forward; everything in "Intentionally NOT changed" above is a time-locked reference and grep will still find `OrgNeuralMesh` / `org-neural-mesh` in those files. Treat them as artifacts of the project at the time of writing.
- If you need the deep audit context: [`docs/audit-staging-2026-04-27/00-summary.md`](docs/audit-staging-2026-04-27/00-summary.md) (formerly `docs/audit-2026-04-27.md`).
- Repo architecture overview: [`docs/architecture/README.md`](docs/architecture/README.md) (formerly `架构图.md` at repo root).

---

## Previous changes

See `git log` for full history. Notable milestones (reverse chronological):

- **2026-05-19** — Repo root cleanup + codename rename (this entry).
- **2026-05-17** — First successful production deploy script.
- **2026-05-15** — Audit-fix roadmap + P0 fix plan; F1/F2/F3/F4 merge commits (DB secondary indexes, Inngest retries with onFailure, 30+ client fetches migrated to apiFetch, removal of 4 unused heavy packages: `mem0ai`, `@a2a-js/sdk`, `@tanstack/react-query`, `@pixellab-code/pixellab`).
- **2026-04-27 to 2026-05-15** — Step D batch-1 and batch-2 overnight audit-fix loops (S1-S7 security / P1-P10 perf / U1-U10 UX / C1-C3 code debt).
- **2026-04-27** — Codebase audit ("Firefly 深度体检报告") — 5 expert parallel scans surfacing 70 issues across security / perf / code-debt / architecture / UX.
- **2026-04-28** — `架构图.md` split into `architecture-current.md` (actual implementation) and `architecture-vision.md` (originally-intended target). The split acknowledged that v0.1 implementation drifted from the original vision.
- **2026-04-25** — Firefly Theater (Phaser pixel demo) sub-module added.
- **2026-04-24** — Project codename `OrgNeuralMesh` established; M0-M3 web app + 76 source files; initial PRD / design / architecture documents.
