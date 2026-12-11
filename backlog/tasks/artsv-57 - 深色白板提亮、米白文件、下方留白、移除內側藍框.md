---
id: ARTSV-57
title: 深色白板提亮、米白文件、下方留白、移除內側藍框
status: Done
assignee: []
created_date: '2026-12-07T20:22:29Z'
updated_date: '2026-12-07T21:46:49Z'
labels:
  - review
  - ux
dependencies: []
priority: medium
ordinal: 106000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-08 選方案 B（圓角維持 8px）：深色模式白板 #050B11 太黑、與純白文件反差過大，文件下緣切出畫面看不到下方圓角。Mock: scratchpad canvas-mock.html 方案 B。改：深色白板提亮到約 #15212C（比左欄 #0D1923 亮）並淡化網格點；深色模式文件底改米白約 #F5F7F9；文件框下方也留 24px 讓四角可見；文件內捲軸內縮不壓圓角；移除文件框內側藍色細框。圓角維持 8px（Borderloop 6px）。三套主題的深色模式都要做等效調整，淺色模式不動。spec §36 / UXR-052。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Reader 深色白板底色約 #15212C，網格點對比降低；Borderloop/Plannotator 深色等效提亮
- [x] #2 深色模式文件底為米白（約 #F5F7F9），文件內文字對比仍 ≥ WCAG AA
- [x] #3 置中模式文件框下緣與白板底部保留 ≥24px，四個圓角都可見；圓角仍 8px（Borderloop 6px）
- [x] #4 文件內捲軸不壓到圓角
- [x] #5 文件框內側藍色細框移除，鍵盤 focus 可見性不退步
- [x] #6 淺色模式外觀不變
- [x] #7 spec §36 / UXR-052、conformance.yml 更新；UXR-052-B/F 測試通過；pnpm verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #67 合併。深色白板 Reader #15212C、Borderloop #1C1F28、Plannotator oklch(0.215)；網格點 10%/線 3.5%。--color-sheet 米白只作用於 Review 自畫的底，artifact 自己的白頁不改。藍框來源是 @plannotator/ui HtmlViewer 的 [data-annotate-armed-ring]，在 review-frame.css 隱藏；鍵盤 focus 改畫在紙外 3px。置中本來就有 24px 下方留白，修的是自由視角往下拖。捲軸靠外框 clip 收在圓角內。Linux CI 全綠；macOS 兩次沒排到 runner（0 steps），依既定規則合併。
<!-- SECTION:NOTES:END -->
