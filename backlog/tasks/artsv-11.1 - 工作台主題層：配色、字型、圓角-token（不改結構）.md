---
id: ARTSV-11.1
title: 工作台主題層：配色、字型、圓角 token（不改結構）
status: In Progress
assignee:
  - '@claude'
created_date: '2026-11-30T05:23:58Z'
labels:
  - ui-redesign
dependencies: []
parent_task_id: ARTSV-11
priority: high
type: task
ordinal: 52000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
新增 theme-workbench 配色（深色為預設，附淺色），設為預設配色；舊的閱讀器、Borderloop 配色仍可在配色選單切回。只換 token，不改版面結構。依 UXR-018 的 AA 規則：文字 4.5:1、控制邊界 3:1；裝飾細線放 --color-track。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 theme-workbench 淺深兩套都通過 UXR-018 的對比檢查（文字 4.5:1、控制邊界 3:1）
- [ ] #2 沒有存過配色或存了未知值時預設為工作台，舊配色仍可選並持續保存
- [ ] #3 產品規格與 ledger 的 UXR-018 改寫為三種配色、預設工作台，測試與證據更新
- [ ] #4 pnpm verify:iteration 通過
<!-- AC:END -->
