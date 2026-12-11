---
id: ARTSV-59.11
title: 第2批｜分段切換改用 ui/toggle-group
status: Done
assignee: []
created_date: '2026-12-10T23:14:34Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-2
dependencies: []
references:
  - https://21st.dev/@ddoemonn/components/segmented-control
parent_task_id: ARTSV-59
priority: medium
ordinal: 110000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#23552 Segmented Control。閱讀/標註、置中/自由視角、7/30/90 天各自手寫。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 ui/toggle-group 依 21st 樣式改寫（滑動選中底塊）
- [x] #2 三處分段切換改用；鍵盤與既有模式切換測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
ui/toggle-group 改寫為分段控制：單一值、滑動底塊（CSSOM 設定 --segment-x/width）、方向鍵移動。審閱模式、白板置中/自由視角、首頁 7/30/90 天，加上連結資料夾篩選與專案加入檔案分頁，共 5 處改用。測試：artsv-59-batch2 ARTSV-59.11 + 既有模式切換測試。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
