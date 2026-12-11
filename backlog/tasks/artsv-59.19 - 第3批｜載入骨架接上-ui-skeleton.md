---
id: ARTSV-59.19
title: 第3批｜載入骨架接上 ui/skeleton
status: Done
assignee: []
created_date: '2026-12-10T23:14:45Z'
updated_date: '2026-12-11T04:51:33Z'
labels:
  - batch-3
dependencies: []
references:
  - https://21st.dev/@shugar/components/skeleton
parent_task_id: ARTSV-59
priority: low
ordinal: 118000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#1767 Geist Skeleton。LoadingState 目前是文字。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 ui/skeleton 依 21st 樣式改寫
- [x] #2 表格與卡片載入改用骨架，保留螢幕閱讀器可讀的載入狀態
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Batch 3：ui/skeleton 改寫（Skeleton/SkeletonTable/SkeletonCards，流光 + reduced-motion）；LoadingState 加 content=table|cards，StateCard 保留可讀的載入文字（aria）。首頁與專案頁用 cards。既有 UXR-032 等測試通過。

verify:iteration（commit 5c0dcd4，PR #71）：exit=0，browser 181 passed (7.5m)。之後只改了 CSS（兩個橫幅的側邊色條改成整圈淡色邊框），重建後 ARV-008/UXR-032/UXR-029 6 passed。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
