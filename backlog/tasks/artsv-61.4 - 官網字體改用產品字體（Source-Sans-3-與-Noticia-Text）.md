---
id: ARTSV-61.4
title: 官網字體改用產品字體（Source Sans 3 與 Noticia Text）
status: Done
assignee: []
created_date: '2026-12-12T12:00:57Z'
updated_date: '2026-12-12T12:10:13Z'
labels:
  - design
  - site
dependencies:
  - ARTSV-61.3
parent_task_id: ARTSV-61
priority: low
ordinal: 128000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
產品 reader 主題的字體是：內文 Source Sans 3、頁面標題 Noticia Text（襯線）、程式碼用系統等寬字體（ui-monospace、SF Mono 等）。Geist 只是沒有套主題時的備用字體，使用者看不到。官網由 Atkinson Hyperlegible 改用這組字體，移除 Atkinson 的 fontsource 依賴；H1 用 Noticia Text，其餘標題用 Source Sans 3 半粗體，字重字距依新字體重調。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 官網不再載入 Atkinson 字體檔
- [x] #2 首頁與文件頁在 1440 與 390 寬下標題不溢出、不換行異常
- [x] #3 pnpm verify:site 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
BaseLayout 改載 @fontsource-variable/source-sans-3 與 @fontsource/noticia-text latin-700；移除兩個 Atkinson 依賴；h1 用 Noticia Text 700、字距 -0.01em，首頁主標 -0.02em、行高 1.02。dist 內無 Atkinson 字體檔；1440 與 390 截圖標題無溢出。commit 8f01553。
<!-- SECTION:NOTES:END -->
