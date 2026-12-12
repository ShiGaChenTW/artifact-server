---
id: ARTSV-61.3
title: 官網色彩改用共用品牌 token
status: To Do
assignee: []
created_date: '2026-12-12T12:00:56Z'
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
- [ ] #1 --nb-* 色彩都來自共用檔，不再寫死值
- [ ] #2 亮暗兩種模式所有文字對比達 WCAG AA（含按鈕、連結、程式碼註解）
- [ ] #3 pnpm verify:site 通過
<!-- AC:END -->
