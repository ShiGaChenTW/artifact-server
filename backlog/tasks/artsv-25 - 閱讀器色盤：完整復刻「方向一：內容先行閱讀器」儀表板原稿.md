---
id: ARTSV-25
title: 閱讀器色盤：完整復刻「方向一：內容先行閱讀器」儀表板原稿
status: Done
assignee: []
created_date: '2026-12-01T18:27:21Z'
updated_date: '2026-12-01T21:00:46Z'
labels:
  - enhancement
dependencies: []
priority: high
ordinal: 62000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-02 要求：深入分析桌面上的原稿（~/Desktop/方向一：內容先行閱讀器 — 儀表板/index.html），把字體、行距、間距、顏色完整復刻到介面。做法：重寫 themes/reader.css（色票改用原稿值並換算成實色；字體 Source Sans 3 + 思源黑體、標題與數字 Noticia Text + 思源宋體，全部自架；頂列 2px 底線、分頁淡藍底加底線、分段按鈕深墨填滿、版本藍色細線、表格表頭深墨線），只在閱讀器色盤生效。規格 UXR-027。取代原本 ARTSV-25 示意圖（目錄與工具列）的方向。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Normal: 閱讀器色盤的字體、字級、頁籤、分段按鈕與版本細線符合原稿；文字對比 AA
- [x] #2 Hostile: 字體全部由本站提供、沒有外部字體請求；程式碼維持等寬；其他色盤不受影響
<!-- AC:END -->
