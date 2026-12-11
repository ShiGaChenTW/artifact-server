---
id: ARTSV-59.4
title: 第1批｜統一通知 toast（Sonner）
status: Done
assignee: []
created_date: '2026-12-10T23:14:24Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-1
dependencies: []
references:
  - https://21st.dev/@isaiahbjork/components/primitive-sonner
parent_task_id: ARTSV-59
priority: high
ordinal: 103000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#27363 Sonner Toast。派工復原（dispatch-toast）與全部解決復原（resolve-all-undo）各自一套。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 新增 toast 系統，樣式用專案 token，月夜／黎明皆正確
- [x] #2 派工復原、全部解決復原改走同一套，復原功能與既有測試行為不變
- [x] #3 複製連結等動作有成功回饋
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
commit 33f6fce。用 base-ui Toast，沒加 sonner 依賴；復原結果更新同一則 toast，不疊第二則。AC3：分享面板本來就有行內「已複製」回饋，沿用。驗證：prs-004、artsv-board-comments、uxr-041

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
