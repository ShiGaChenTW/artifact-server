---
id: ARTSV-59.2
title: 第1批｜新增 ui/tooltip，圖示按鈕改用
status: Done
assignee: []
created_date: '2026-12-10T23:14:22Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-1
dependencies: []
references:
  - https://21st.dev/@originui/components/tooltip
parent_task_id: ARTSV-59
priority: high
ordinal: 101000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#206 Origin UI Tooltip。現在 161 處靠 title=。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 新增 components/ui/tooltip.tsx（base-ui Tooltip）
- [x] #2 審閱工具列與頂部列的純圖示按鈕改用 tooltip，鍵盤聚焦時也出現
- [x] #3 保留 aria-label，不靠 tooltip 當唯一名稱
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
commit 1af92bd。base-ui Tooltip，focus 也會顯示；aria-label 保留。驗證：frontend-mvp、uxr-041 hover 斷言

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
