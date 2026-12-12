---
id: ARTSV-61.4
title: 官網字體改用 Geist
status: To Do
assignee: []
created_date: '2026-12-12T12:00:57Z'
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
官網字體由 Atkinson Hyperlegible 改為共用檔的 Geist 與 Geist Mono，移除 Atkinson 的 fontsource 依賴；標題字重與字距依新字體重調。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 官網不再載入 Atkinson 字體檔
- [ ] #2 首頁與文件頁在 1440 與 390 寬下標題不溢出、不換行異常
- [ ] #3 pnpm verify:site 通過
<!-- AC:END -->
