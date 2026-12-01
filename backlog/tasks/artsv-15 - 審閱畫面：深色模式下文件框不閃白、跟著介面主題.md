---
id: ARTSV-15
title: 審閱畫面：深色模式下文件框不閃白、跟著介面主題
status: In Progress
assignee: []
created_date: '2026-12-01T08:46:41Z'
updated_date: '2026-12-01T09:21:11Z'
labels:
  - review
dependencies: []
references:
  - apps/web/src/review-frame/review-frame.css
priority: high
type: enhancement
ordinal: 53000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-01：深色模式下 HTML 檔案載入時是白底，眼睛瞬間不舒服。選方案 A＋B。A：文件框載入前用深色底，載完再淡入。B：文件框的 color-scheme 跟著介面主題，讓自帶 prefers-color-scheme 深色樣式的 HTML 顯示作者的深色版。現況：apps/web/src/review-frame/review-frame.css 強制 iframe 白底＋color-scheme: light。不做：強制反轉配色（方案 D）。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 深色主題下開檔，載入完成前文件框不出現白色畫面
- [x] #2 有 prefers-color-scheme: dark 樣式的 HTML 在深色主題顯示深色版，淺色主題顯示淺色版
- [x] #3 沒設背景又寫死深色文字的 HTML 退回白底，不會出現深底深字
- [x] #4 版本原始位元組與原始連結不變；標註錨點、留言位置不受影響
- [x] #5 規格補需求條目，單元與瀏覽器測試通過，verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-01 實作：review-frame 的文件框在深色主題用 color-scheme: dark＋介面底色，淺色或需要白底時用 light＋白底；文件畫好前隱藏，畫好後淡入 140ms（減少動態時不淡入），1.5 秒保底顯示。新增 frame-sheet.ts 在審閱渲染時回報文字與背景對比，深色下內文或超過四分之一樣本低於 3:1 就退回白底。外層 .as-artifact-frame 改透明。規格 project/spec/review-dark-frame-spec.md，ledger UXR-021。verify:iteration exit 0（單元 408、瀏覽器 112）。未驗證：Safari/Firefox、背景圖與漸層、24 段以後的文字、1.5 秒保底沒有測試。
<!-- SECTION:NOTES:END -->
