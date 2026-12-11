---
id: ARTSV-59.7
title: 第1批｜檔案篩選改用日期區間選擇器
status: Done
assignee: []
created_date: '2026-12-10T23:14:28Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-1
dependencies: []
references:
  - https://21st.dev/@kuratlielia/components/date-range-picker
parent_task_id: ARTSV-59
priority: high
ordinal: 106000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#35052 Date Range Picker。目前兩個原生 type=date 加兩顆日曆按鈕。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 review-files 的「更新時間起／早於」換成單一日期區間按鈕＋彈出月曆，左側有今天／近 7 天／近 30 天預設
- [x] #2 篩選結果與 URL 參數行為不變，可清除
- [x] #3 鍵盤可操作，深色主題月曆不再是瀏覽器白底
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
commit 33f6fce。自建月曆（files-date-range.tsx），無新依賴；迄日含當天＝updatedBefore 存隔天，URL 參數意義不變。驗證：uxr-034 UXR-034-B；截圖同上

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
