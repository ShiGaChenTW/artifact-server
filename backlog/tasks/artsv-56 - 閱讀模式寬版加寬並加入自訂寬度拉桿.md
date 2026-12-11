---
id: ARTSV-56
title: 閱讀模式寬版加寬並加入自訂寬度拉桿
status: Done
assignee: []
created_date: '2026-12-07T18:15:31Z'
updated_date: '2026-12-07T19:27:49Z'
labels:
  - review
  - ux
dependencies: []
priority: medium
ordinal: 105000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-08 要求：閱讀文件時寬版寬度要更寬，並可用拉桿自由調整。目前 boardDocumentWidths（apps/web/src/review/review-board.tsx:28）寬版 1040、display cap 1040（ARTSV-33 的視野理由）。新規則：寬版 1280（cap 1280）；寬度選單加自訂拉桿 480–1600 step 20，即時套用，cap 等於選定寬度；視窗較窄時照既有規則縮到視窗；選擇存 localStorage。spec 新增 §35 / UXR-051，取代 1040 cap 規則。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 寬版選項為 1280px，置中時文件實際顯示寬度在 ≥1400px 視窗可達 1280px
- [x] #2 寬度選單有自訂寬度拉桿（input range，有可讀標籤與目前 px 值），480–1600、step 20，拖動即時改變文件寬度
- [x] #3 鍵盤可操作拉桿（方向鍵每次 20px），aria-valuetext 含 px
- [x] #4 選定寬度（預設、寬版或自訂）存 localStorage，重新載入後保留；存取失敗時回到原始寬度且不報錯
- [x] #5 視窗比選定寬度窄時，文件縮到視窗可用寬度，不出現水平捲動
- [x] #6 spec §35 / UXR-051 與 conformance.yml 更新，review-board-spec 的 1040 cap 理由標為被取代
- [x] #7 UXR-051-B/F 瀏覽器測試通過，既有寬度相關測試更新後全過，pnpm verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #66 合併。寬版 1280、自訂拉桿 480–1600 step 20、localStorage 持久化。§35/UXR-051 寫在 review-refinements-spec.md。1440 視窗受左欄限制寬版排版約 1060，放大可達 1280；1920 視窗驗 1280/1360 排版寬。CI 9 項全綠（含 macOS）。
<!-- SECTION:NOTES:END -->
