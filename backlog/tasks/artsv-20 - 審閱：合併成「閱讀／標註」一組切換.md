---
id: ARTSV-20
title: 審閱：合併成「閱讀／標註」一組切換
status: In Progress
assignee: []
created_date: '2026-12-01T08:47:04Z'
updated_date: '2026-12-01T11:31:24Z'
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
- [x] #1 動作列只有一組「閱讀／標註」切換
- [x] #2 閱讀時無法建立留言；標註時文件內連結與控制項不作用
- [x] #3 Esc 在閱讀與標註間切換；選擇記在瀏覽器，讀取失敗回到閱讀
- [x] #4 規格、文案與瀏覽器測試更新，verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
實作（未 commit）：
- 動作列只剩一組「閱讀／標註」（審閱模式）；全螢幕同一個切換鈕；指令面板「切換到標註」。useReviewMode（review-board.tsx）＋純函式 review-mode.ts。
- 閱讀＝置中版面＋框內唯讀（review-frame readOnlyNow：host 支援模式且非標註時 readOnly），連結與控制項照常、點元素與選文字都不開編輯框；既有標記照樣顯示、可點開留言串（唯讀）。留言抽屜不顯示新增留言框，改顯示提示與「切換到標註」按鈕；回覆、編輯、標為已解決照常可用。shell 端也拒收閱讀時 frame 送來的 as-review-submit。
- 標註＝白板版面＋標註行為。窄螢幕／觸控沿用現有窄版白板（context、大綱、狀態卡），留言走抽屜。
- Esc：對話框、popover、抽屜、全螢幕留言面板、框內編輯框先關；都沒有才切換。全螢幕時標註→閱讀→離開全螢幕。焦點在 artifact 內且為閱讀時 Esc 屬於頁面，可用 Cmd/Ctrl+Shift+A。
- 儲存：artifact-review-mode（reading/annotate）；舊 artifact-review-board=board 讀成標註，下次選擇時移除舊 key；讀取失敗、未知值、寫入失敗都回到閱讀（沿用 UXR-012-F 語意，所以 storage 被封鎖時無法新增留言）。
- 深連結 ?thread=：兩種模式都開留言抽屜並選取該串，不改變儲存的模式；回覆不需切換。
- 規格：UXR-023（conformance.yml、review-refinements-spec.md §7）、UXR-012／UXR-006 敘述更新；GLOSSARY 改為 閱讀／標註、白板檢視。
- 測試：tests/client/review-mode.test.ts、tests/browser/uxr-023-reading-annotate.spec.ts；既有白板與模式測試改成新模型。

驗證：pnpm verify:iteration exit 0（2026-12-01，瀏覽器 116 passed）；UXR-023 以 project/evidence/browser.json 標為 verified。狀態維持 In Progress，未 commit。

2026-12-01 Scott 改規則：儲存讀不到時仍從閱讀開始；寫不進去或被擋時切換照樣生效，只記在這個分頁，重新載入回到閱讀。UXR-023-F、UXR-012-F 措辭與測試更新，verify:iteration exit 0。
<!-- SECTION:NOTES:END -->
