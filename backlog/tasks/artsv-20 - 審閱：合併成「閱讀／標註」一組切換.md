---
id: ARTSV-20
title: 審閱：合併成「閱讀／標註」一組切換
status: To Do
assignee: []
created_date: '2026-12-01T08:47:04Z'
labels:
  - review
dependencies: []
references:
  - project/prototypes/artifact-server-ui-flow.fig
priority: high
type: enhancement
ordinal: 58000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-01。原本「閱讀／審閱白板」和「標註模式／互動模式」兩組合併。閱讀＝置中版面＋互動（連結控制項照常運作，不能留言）。標註＝白板版面＋標註（點元素或選文字留言，連結按鈕不作用）。Esc 在閱讀與標註間切換。相關：apps/web/src/review/review-board.tsx useBoardMode、i18n review-app.ts。原型：第 2、7 張。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 動作列只有一組「閱讀／標註」切換
- [ ] #2 閱讀時無法建立留言；標註時文件內連結與控制項不作用
- [ ] #3 Esc 在閱讀與標註間切換；選擇記在瀏覽器，讀取失敗回到閱讀
- [ ] #4 規格、文案與瀏覽器測試更新，verify:iteration 通過
<!-- AC:END -->
