---
id: ARTSV-59.21
title: 第3批｜封存橫幅改版
status: Done
assignee: []
created_date: '2026-12-10T23:14:47Z'
updated_date: '2026-12-11T04:51:33Z'
labels:
  - batch-3
dependencies: []
references:
  - https://21st.dev/@sean0205/components/c-alert-14
parent_task_id: ARTSV-59
priority: low
ordinal: 120000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#29279 Alert With Frame Actions。review-archive-banner。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 說明在左、動作在右的版式，月夜／黎明皆正確
- [x] #2 既有 ARV-008 測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Batch 3：封存橫幅改為 圖示｜說明｜動作 的 grid 版式，左側 2px cool 邊；手機版改直排。ARV-008 測試通過。

verify:iteration（commit 5c0dcd4，PR #71）：exit=0，browser 181 passed (7.5m)。之後只改了 CSS（兩個橫幅的側邊色條改成整圈淡色邊框），重建後 ARV-008/UXR-032/UXR-029 6 passed。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
