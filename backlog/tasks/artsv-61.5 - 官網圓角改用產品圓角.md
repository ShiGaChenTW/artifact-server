---
id: ARTSV-61.5
title: 官網圓角改用產品圓角
status: Done
assignee: []
created_date: '2026-12-12T12:00:59Z'
updated_date: '2026-12-12T12:10:13Z'
labels:
  - design
  - site
dependencies:
  - ARTSV-61.4
parent_task_id: ARTSV-61
priority: low
ordinal: 129000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
官網目前所有圓角為 0。改用產品 reader 主題的圓角：卡片、按鈕、輸入框、程式碼區塊、Aside、搜尋框與選單 6px，小標籤 4px。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 官網元件圓角來自共用檔，不再有寫死的 0
- [x] #2 亮暗兩種模式截圖檢查沒有圓角與邊框錯位
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tailwind --radius-sm 4px、md/lg/xl 6px（var(--brand-radius*)）；globals/prose/Steps 的 0 改 brand 圓角；首頁按鈕、卡片格、面板 6px，小標籤 4px，卡片格以外框裁切避免邊線錯位。亮暗截圖檢查無錯位。commit 8f01553。
<!-- SECTION:NOTES:END -->
