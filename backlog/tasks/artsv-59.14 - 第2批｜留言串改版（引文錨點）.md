---
id: ARTSV-59.14
title: 第2批｜留言串改版（引文錨點）
status: Done
assignee: []
created_date: '2026-12-10T23:14:38Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-2
dependencies: []
references:
  - https://21st.dev/@felipemenezes098/components/comment-thread-1
parent_task_id: ARTSV-59
priority: medium
ordinal: 113000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#19067 Inline Anchored Comment Thread。review-comments.tsx 1,343 行，篩選列擠兩行。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 每則留言串顯示引文區塊、作者列、回覆縮排、底部回覆框
- [x] #2 篩選改成一行
- [x] #3 派工、解決、回覆行為與既有 UXR 測試不變
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
留言卡：作者列加首字頭像、引文區塊（anchor originalText，三行截斷）、回覆縮排加細線、回覆框在卡片底部（沿用 Reply 展開）。篩選列不換行，窄面板橫向捲動。UXR-040/041/042/044、artsv-board-comments、review-wave-three 通過；新增 artsv-59-batch2 ARTSV-59.14。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
