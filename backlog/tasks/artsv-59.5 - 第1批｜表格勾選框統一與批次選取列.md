---
id: ARTSV-59.5
title: 第1批｜表格勾選框統一與批次選取列
status: Done
assignee: []
created_date: '2026-12-10T23:14:26Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-1
dependencies: []
references:
  - https://21st.dev/@felipemenezes098/components/table-07
parent_task_id: ARTSV-59
priority: high
ordinal: 104000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#22173 Table with Row Selection。6 個檔案 9 處原生 checkbox。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 review-files、projects-files、comparison-preview、webmcp、review-app 的原生 checkbox 全改 ui/checkbox
- [x] #2 表格選取後顯示「已選 N 個」與批次動作，支援全選／半選狀態
- [x] #3 鍵盤可勾選，既有檔案批次操作測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
commit 33f6fce。表頭 aria-checked=mixed、Space 勾選、Shift 範圍選取保留。驗證：tests/browser/files.spec.ts、uxr-029、uxr-035

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
