---
id: ARTSV-19
title: 審閱動作列：目錄鈕移到第二行，「設為目前版本」改底線文字
status: In Progress
assignee: []
created_date: '2026-12-01T08:47:03Z'
updated_date: '2026-12-01T12:23:16Z'
labels:
  - review
dependencies: []
references:
  - project/prototypes/artifact-server-ui-flow.fig
priority: low
type: enhancement
ordinal: 57000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-01 原型評論 2、7。目錄按鈕從頂列移到動作列最左、檔名前；版本面板的「設為目前版本」從外框按鈕改成一般字重、內文色、加底線的文字連結。原型：第 2–9、4 張。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 目錄鈕位於動作列最左，快捷鍵 T 不變
- [x] #2 「設為目前版本」為底線文字樣式，行為不變
- [x] #3 瀏覽器測試更新，verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
目錄鈕從 AppTopBar 的 leading 移到審閱動作列（.as-titlebar）第一個位置、檔名前；保留「目錄」標籤、數量、T 提示、aria-keyshortcuts="T [" 與抽屜開關，頂列其他行為不變。窄螢幕（390px）檔名與目錄鈕同列、其餘動作換行，無橫向捲動。
「設為目前版本」改為內文色、一般字重、底線的文字按鈕（仍是 <button>，無框無底色），鍵盤焦點 2px 外框；確認中 trigger 設 disabled，顯示淡色＋點狀底線。
新增 UXR-025（conformance.yml、review-refinements-spec.md §8 action-bar）與 tests/browser/uxr-025-action-bar.spec.ts（UXR-025-B / UXR-025-F）。

pnpm verify:iteration 2026-12-01 結束碼 0；瀏覽器 118 個測試全過（含 UXR-022、UXR-023、UXR-025）。
<!-- SECTION:NOTES:END -->
