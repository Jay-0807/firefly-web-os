# M3 规则治理 — PRD(核心 3 项)

> 承接 M1(记住)+ M2(复用),M3 = 让沉淀的规则**可纠正、可追溯、可淘汰**。PM 选定核心 3 项,ROI 配置化推下次(它需要 migration,价值最低)。
> **关键:本 3 项全部纯代码改动,无 migration**(`decision_precedents` 的 status/supersedes_id/scope 列在 0007 已建)。

## 范围

| 项 | 一句话 | 后端 | 前端 |
|---|---|---|---|
| ① 决策卡撤回 | 拍错能反悔,撤回 = 标 `status='superseded'`,以后不再被 precedent-matcher 命中 | POST `/precedents/[id]/supersede` | 详情弹窗内 [撤回] 按钮 |
| ② 先例详情页 | 能查"这条规则谁定、何时、为什么、选了啥" | GET `/precedents/[id]` | PrecedentDetailModal 弹窗 |
| ③ "情况已变"重协商 | 旧规则过时时 agent 可标记,触发重新讨论 + 规则演进链 | runWithPrecedent 检测 + recordPrecedent supersede 链 | (复用现有,无新 UI) |

## 详细设计

### ① 撤回(Supersede)
- **API**: `POST /api/theater/precedents/[id]/supersede`
  - 权限:`session.role === 'owner'`(CEO)**或** `precedent.decided_by === session.employeeId`(原决策人)。否则 403。
  - 校验:precedent 必须 status='active'(已 superseded 返 409 幂等成功)。
  - 动作:`UPDATE decision_precedents SET status='superseded' WHERE id`。
  - 返回:`{ success, data: { id, status } }`。
- **效果**:precedent-matcher 已 `WHERE status='active'`,撤回后自动不再命中。
- **前端**:详情弹窗底部 [撤回这条规则] 按钮 → POST → 本地 store 立即从 precedents 列表移除(不死等 SSE,gotcha ④)。

### ② 详情页
- **API**: `GET /api/theater/precedents/[id]`
  - 仅本 org(session.orgId 过滤)。**显式选列排除 embedding(vector)**(gotcha ③)。
  - 返回:id / question / options(全 3 方案)/ chosenOption / rationale / decidedByName / decidedAt / status / scope / supersedesId。
- **前端**: `PrecedentDetailModal.tsx`(复用 DecisionCard 浮窗样式,z-index 13)
  - PrecedentList 每条加点击 → store.setSelectedPrecedentId(id) → modal fetch 详情 + 展示
  - 展示:议题 / 3 方案(高亮被选)/ 拍板人 + 时间 / 理由 / 状态徽章(active/superseded)/ [撤回] 按钮(仅 active + 有权限时显示)

### ③ "情况已变"重协商 + 演进链
- **对齐发言 prompt 改**(runWithPrecedent):允许 agent 说"情况已变"+ 原因,否则同意对齐。
- **检测**:对齐发言全收完后,正则 `情况已变|情况不同|这次不一样|不再适用|需要重新` 命中任一 → outdated。
- **outdated 路径**:
  - 不 finalize(不出报告、不置 completed),`UPDATE session SET applied_precedent_id=matched.id`(outcome 留 null,session 不关)
  - `runWithPrecedent` 返回 `{ outdated: true }`
  - `runMeetingDiscussion` 不 return,**回落正常 round-robin**(重新讨论)
- **演进链**(recordPrecedent,/decide 时):
  - 读 session.applied_precedent_id;若有(= 这场是重协商)→ 新先例 `supersedes_id = 旧 id` + 旧先例 `status='superseded'`
  - 这样:旧规则被自动淘汰,新规则带链可追溯
- **限制**:同议题(同 chip)agent 通常不会自发说"情况已变";本功能提供机制,自然触发依赖议题确实变化。M3 只保证机制正确。

## Acceptance Criteria
- AC1: 撤回后 GET /precedents 列表不再含该条(status 过滤),precedent-matcher 不再命中
- AC2: 非 owner 非原决策人撤回 → 403
- AC3: 详情页显示全 3 方案 + 拍板人 + 理由 + 状态徽章
- AC4: 详情 API 不返回 embedding 列(不崩 driver)
- AC5: agent 说"情况已变" → 不出"命中先例"报告,而是开正常讨论
- AC6: 重协商后 CEO 拍新板 → 新先例 supersedes_id 指向旧 + 旧标 superseded

## 风险
- runWithPrecedent 改动可能影响 M2 happy path → 改成 outdated 分支早返回,happy path 逻辑不动
- 双 gather sleep(回落时 6s 重复)→ 接受(罕见路径 + 叙事合理)
- 权限校验别漏 → 撤回是破坏性操作,owner/decidedBy 双重判定
