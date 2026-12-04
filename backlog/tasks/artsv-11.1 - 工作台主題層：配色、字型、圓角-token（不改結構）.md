---
id: ARTSV-11.1
title: 工作台主題層：配色、字型、圓角 token（不改結構）
status: Done
assignee:
  - '@claude'
created_date: '2026-11-30T05:23:58Z'
updated_date: '2026-12-04T05:23:41Z'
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
- [x] #1 theme-workbench 淺深兩套都通過 UXR-018 的對比檢查（文字 4.5:1、控制邊界 3:1）
- [x] #2 沒有存過配色或存了未知值時預設為工作台，舊配色仍可選並持續保存
- [x] #3 產品規格與 ledger 的 UXR-018 改寫為三種配色、預設工作台，測試與證據更新
- [x] #4 pnpm verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-11-30：新增 apps/web/src/themes/workbench.css（淺深兩套），review-palette.ts 改成三種配色、預設工作台；UXR-018 規格與 ledger 改寫並附 browser.json 證據。依 UXR-018 的 3:1 規則，控制邊界 --color-rule 用 #6B6E7D（深）／#80838F（淺），參考風格的 #22232A 細線放 --color-track。淺色版是依同一規則推導的，提案只畫了深色。verify:iteration exit 0（瀏覽器 104 項通過）。主要按鈕還沒改成膠囊形狀，留給 11.2/11.3 的元件改寫。

2026-11-30 晚：Scott 在 dev build 看過後否決工作台配色，fc5664f 撤回成閱讀器配色，PR #9 關閉未合併。main 上沒有 theme-workbench；本卡視為結案（否決）。
<!-- SECTION:NOTES:END -->
