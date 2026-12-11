---
id: ARTSV-59.6
title: 第1批｜空狀態加圖示、說明與主要動作
status: Done
assignee: []
created_date: '2026-12-10T23:14:27Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-1
dependencies: []
references:
  - https://21st.dev/@serafimcloud/components/empty-state
parent_task_id: ARTSV-59
priority: high
ordinal: 105000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#1435 Empty State。API 金鑰、公開連結、垃圾桶、待處理只有兩行字。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 product.tsx 的 EmptyState 支援圖示、標題、說明、主要動作
- [x] #2 API 金鑰、公開連結、垃圾桶、首頁待處理改用，各有合適的下一步按鈕或說明
- [x] #3 月夜／黎明截圖確認
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
commit 33f6fce。EmptyState 加 icon、compact。截圖：~/Documents/-Inbox/2026-12-11_review_component-inventory/batch1-shots/（moon/dawn）

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
