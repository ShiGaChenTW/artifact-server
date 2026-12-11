---
id: ARTSV-59.9
title: 第1批｜刪除未使用的 ui/card
status: Done
assignee: []
created_date: '2026-12-10T23:14:31Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-1
dependencies: []
parent_task_id: ARTSV-59
priority: medium
ordinal: 108000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：。Scott 決定刪除；skeleton、tabs、toggle-group 保留給第 2、3 批。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 components/ui/card.tsx 刪除，typecheck 與 build 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
commit 2718f80。typecheck、build 通過

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
