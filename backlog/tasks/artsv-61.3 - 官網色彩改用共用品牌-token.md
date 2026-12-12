---
id: ARTSV-61.3
title: 官網色彩改用共用品牌 token
status: Done
assignee: []
created_date: '2026-12-12T12:00:56Z'
updated_date: '2026-12-12T12:10:13Z'
labels:
  - design
  - site
dependencies:
  - ARTSV-61.1
parent_task_id: ARTSV-61
priority: medium
ordinal: 127000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
apps/site/src/styles/globals.css 的 --nb-* 色彩（背景、前景、卡片、muted、主色、邊框、ring、狀態色）改成指向共用檔，亮暗兩組都改。首頁的裝飾形狀、程式碼區塊、搜尋高亮一起檢查。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 --nb-* 色彩都來自共用檔，不再寫死值
- [x] #2 亮暗兩種模式所有文字對比達 WCAG AA（含按鈕、連結、程式碼註解）
- [x] #3 pnpm verify:site 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
--nb-* 色彩全部指向 packages/brand；暗色區塊不再寫色值。TeamWelcome 卡片改用品牌夜色。首頁裝飾形狀（多色檔案圖示）與 Cloudflare 橘色是裝飾與合作夥伴品牌，保留原值。對比：Playwright 掃 5 頁 x 亮暗所有文字節點，0 項低於 AA（麵包屑分隔符改 aria-hidden 並用 muted 全色）。pnpm verify:site exit 0。commit 8f01553。
<!-- SECTION:NOTES:END -->
