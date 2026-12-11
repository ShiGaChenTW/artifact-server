---
id: ARTSV-59.10
title: 第2批｜下拉選單改用自訂 Select
status: Done
assignee: []
created_date: '2026-12-10T23:14:33Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-2
dependencies: []
references:
  - https://21st.dev/@originui/components/select
parent_task_id: ARTSV-59
priority: medium
ordinal: 109000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#268 Origin UI Select。native-select（5 處）、palette-select、review-folders、目錄排序。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 新增 ui/select（base-ui Select），桌面改用，手機寬度保留原生
- [x] #2 目錄抽屜排序、檔案頁類型篩選、專案選擇外觀與輸入框一致
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
ui/select (base-ui Select) 取代 NativeSelect 全部用處與 review-folders、目錄抽屜排序；寬度 ≤760px 改渲染原生 select。觸發鈕為欄位樣式（32px、6px 圓角、欄位框線），兩種都帶 data-value。調色盤選單維持原生（工具列按鈕樣式，手機已有 PaletteMenuGroup）；版本比較的兩個 select 未改（不在本票清單）。測試：tests/browser/artsv-59-batch2.spec.ts ARTSV-59.10；既有 selectOption 改用 chooseOption/expectChosen。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
