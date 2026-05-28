# /knowledge 页面批判报告

署名：Steve Jobs
范围：`web/app/(app)/knowledge/page.tsx` + `web/i18n/messages/zh.json` 的 `knowledge.*`

---

## 1. 第一印象：文档仓库，而不是"喂 agent 的大脑" — P0

进页面看到的是：书本图标、`BookOpen`、卡片网格、"新建文档"按钮。这和 Notion/飞书文档没有任何区别。
- `page.tsx:88` CTA 文案 `newDoc` = "新建文档"，不是"喂给 agent"、"新增知识"、"教 agent"。
- `page.tsx:164` 卡片主视觉是 `BookOpen`，弱化了"这是被 agent 实时检索的知识"这一根本属性。
- 卡片信息只有 `标题 + 摘要 + namespace + createdAt`（`page.tsx:160-174`），**没有任何 agent 相关的信号**：最近被哪个 agent 检索过？被检索了几次？命中率？——零。
- `subtitle`（zh.json:343）文案说对了"Agent 每次推理都会 RAG 查询这里"，但视觉上完全没兑现这句承诺。文案在替 UI 道歉。

3 秒内感受不到"agent 在用这里"。这是一个静态的文档库 UI，配了一句 RAG 口号。

## 2. 无意义的复杂度 — P1

- **ns tab 4 个全量铺开**（`page.tsx:94`）：默认进入 `company`（line 34），但 tab 栏仍渲染 `department` / `project`，即使这两类目前没有数据也不会隐藏、不显示计数。用户点进去看到空列表，不知道是"没有"还是"没加载"。应该：只在存在数据时渲染对应 tab，或显示计数 badge（如 `部门 (0)`）。
- **搜索/列表切换逻辑黏糊**（`page.tsx:120-135` + `137-178`）：搜索态下列表被整个替换，只能靠右上角"清空"按钮回到列表。但按钮文案是 `clear`，语义是"清空搜索词"还是"关闭搜索结果"？不清楚。切换 ns tab 时会顺带清空搜索（line 99-102），但用户没有明示信号。
- **搜索结果点开走的是 `docs.find`**（`page.tsx:141-144`）：如果搜索结果里有一条属于当前未选中的 ns（因为 search 允许 `ns==='all'` 时跨 namespace），`docs.find` 会返回 `undefined`，点击没反应，没有任何错误提示。静默失败。

## 3. 缺失的契约项 — P0

契约明确要求的三件事，这个页面**一件都没做**：

1. **上传进度条 + 取消** — 没有上传。整个页面只支持 textarea 手敲 markdown（`page.tsx:328-333`, `429-434`），没有 `<input type="file">`、没有拖拽区、没有进度条、没有取消。PDF/DOCX/长文档的场景完全不存在。
2. **每条目的处理状态**（待处理 / 索引中 / 可检索 / 失败）— 列表 Card 上**没有任何状态 badge**（`page.tsx:160-174`）。`KnowledgeDoc` 类型（line 22-28）里甚至没有 `status` 字段。用户保存完一篇长文档，不知道 embedding 是否完成、是否可被检索。
3. **失败重试** — 既然没有状态字段，也就没有"重试"按钮。失败的条目会被当成正常条目展示，给用户假象。

此外还缺：
- **无 markdown 预览**（`page.tsx:328`, `429`）：纯 textarea + `font-mono text-xs`，用户写表格、标题、代码块完全盲写。RAG 入库的 chunk 质量直接由这里的格式决定，但用户看不到。
- **无 RAG 可观测性**：chunk 数、token 数、向量维度、最近 N 次检索命中、被哪些 agent 检索过——全部缺失。这个页面对"agent 在用"完全无感。
- **保存后没有 embedding 进度反馈**（`page.tsx:341, 449`）：按钮文案是 `embedding...` / `reEmbedding...`，但 fetch 完成就返回（line 290），embedding 是否真完成？前端不知道。Dialog 直接关闭（line 293, `onCreated`）。

## 4. 不一致 — P2

- **score 精度**：渲染处 `r.score.toFixed(3)`（`page.tsx:248`），硬编码 3 位小数。但 i18n key `score` = `"分数 {score}"`（zh.json:365），"分数"二字中性到毫无意义——到底是 cosine similarity（0–1）、距离（越小越好）、还是 rerank score？不同语义下 0.412 的含义完全相反。
- **搜索结果 vs 列表视觉割裂**：列表是 3 列卡片网格（`page.tsx:153`），搜索结果是单列列表（line 235）。同样是"一个文档条目"的两种呈现，信息密度、对齐、间距全不同。用户做完搜索再回到列表，视觉上有撕裂感。
- **Badge 系统混乱**：列表里用 `variant="outline"` 显示 namespace（line 169），搜索结果里同时用 `outline`（namespace, line 246）和 `secondary`（score, line 248），没有统一的语义规则。

## 5. 情感 — P1

这是一个"填表格"界面，不是"养 agent"界面。

- Empty state 文案（zh.json:353）说"Agent 每一步都会查知识库…SOP、产品文档、决策记录、会议纪要传上来"——**"传上来"三个字暴露了谎言**：页面根本不支持"传"，只能"手敲"。
- 没有任何"这篇文档昨天被 agent 用了 17 次"、"这篇内容 agent 从没检索过（考虑删除）"这类反馈。用户在黑盒里喂食。
- 删除文案（zh.json:367）倒是很好——"Agent 将不再检索到此内容"是全页面**唯一**一句把"知识"和"agent 行为"联系起来的话。这句话的语气应该贯穿整个页面，而不是只在删除弹窗里出现一次。

用户写完一篇 2000 字的 SOP，点保存，dialog 关闭，卡片出现在列表，没有任何"agent 已经能查到了"的确认。这种沉默就是产品死亡的味道。

---

## P0 + P1 清单（≤6 条）

1. **[P0]** 列表卡片增加 agent 视角信号：处理状态 badge（索引中/可检索/失败）+ 最近检索次数/时间戳；`KnowledgeDoc` 补 `status` 字段。
2. **[P0]** 实现契约要求的文件上传：拖拽区 + 进度条（非 spinner）+ 取消按钮 + 失败重试按钮。textarea 只保留用于短笔记。
3. **[P0]** 保存/embedding 做成两阶段反馈：保存瞬时成功 → 卡片出现时带"索引中"状态 → 轮询或 SSE 更新为"可检索"。不再用 dialog 按钮文案冒充进度。
4. **[P1]** markdown 编辑器加实时预览（左右分栏或 tab），让用户看到 chunk 边界预期。
5. **[P1]** 搜索结果与列表卡片统一视觉语言；score 改为有语义的标签（如"相关度 82%"）；搜索态下增加明显的"返回列表"入口，而不是一个模糊的 `clear`。
6. **[P1]** ns tab 只渲染有数据的命名空间，或附带计数 badge；搜索结果点击失效的静默 bug（跨 ns `docs.find` 返回 undefined）需要修复或改为直接用 search 结果自带的数据打开 drawer。
