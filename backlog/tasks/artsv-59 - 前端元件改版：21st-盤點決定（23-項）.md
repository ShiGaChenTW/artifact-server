---
id: ARTSV-59
title: 前端元件改版：21st 盤點決定（23 項）
status: Done
assignee: []
created_date: '2026-12-10T23:13:38Z'
updated_date: '2026-12-11T04:51:33Z'
labels: []
dependencies: []
references:
  - >-
    https://scottmac-studio.tail717e69.ts.net/review?artifact=art_f4ffc8d5-e805-49c7-a043-48ebb5ae5c15&project=prj_9c26476c-5275-4e52-bc02-f6b9ee6c335b
priority: medium
ordinal: 99000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
來源：2026-12-11 元件盤點（Artifact Server art_f4ffc8d5，本機 ~/Documents/-Inbox/2026-12-11_review_component-inventory）。Scott 決定 23 項全部採用 21st 候選；card 刪除，skeleton/tabs/toggle-group 保留並改寫接上頁面。分三批做：第 1 批＝4 個高優先＋缺的基礎元件（kbd、tooltip、dropdown-menu、toast）＋刪 card；第 2 批＝中優先頁面元件；第 3 批＝低優先。每批一個 PR、pnpm verify:iteration 通過、交 Scott 看過再進下一批。21st 元件多為 Radix，一律取版型與互動、改用 base-ui 與專案 token，不直接貼上。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 三批子票全部 Done
- [x] #2 card.tsx 刪除；skeleton、tabs、toggle-group 各至少一處頁面引用
- [x] #3 每批 PR 的 pnpm verify:iteration 輸出附在子票
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
三批 PR：#69（batch 1）、#70（batch 2）、#71（batch 3），各批 verify:iteration exit=0，輸出已附在子票。AC#2：card.tsx 已刪除；skeleton、tabs、toggle-group 都有頁面引用。AC#1 等 Scott 審閱、合併後才把子票改為 Done。

三批全部合併進 main（PR #69 含 #70、#71）。併入 main 時依 main 較新的規格處理衝突：派工通知採 main 的側欄內嵌版（UXR-046–049），59.4 的共用 toast 僅保留於其他通知；頂欄不印快捷鍵（UXR-050）。
<!-- SECTION:NOTES:END -->
