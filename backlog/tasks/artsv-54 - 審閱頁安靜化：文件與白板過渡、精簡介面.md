---
id: ARTSV-54
title: 審閱頁安靜化：文件與白板過渡、精簡介面
status: Done
assignee: []
created_date: '2026-12-07T08:53:28Z'
updated_date: '2026-12-07T15:42:51Z'
labels: []
dependencies: []
priority: high
ordinal: 103000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-07 要求審閱頁「安靜專業」，並指出文件與白板之間過渡生硬。範圍：(A) 白板文件框過渡：紙周圍光暈、網格往紙邊淡出、紙有外框+分層陰影+圓角；(B) 介面精簡：頂列與底列不再顯示按鍵提示（改 tooltip）、數字 0 的計數不顯示、全頁只留一個強調色（交給 Agent 改外框）、頂列按鈕與左側面板少用框線改用間距分組。不含：標題字體、深色畫布亮度 token、大綱目前位置樣式、紙等於文件全長（ARTSV-55）。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 白板文件框有 1px 淡外框、2–3 層柔和陰影、6–8px 圓角，縮放與自由視角下正確
- [ ] #2 紙周圍有比底色亮一階的光暈，網格點離紙越近越淡，遠處網格保留；淺色模式與 Borderloop 各有對應值
- [ ] #3 審閱頁頂列與底列不再顯示按鍵提示，快捷鍵仍可用且出現在 tooltip/aria-keyshortcuts 與快捷鍵說明；數字為 0 的計數不顯示
- [ ] #4 交給 Agent 改為外框樣式，審閱頁其他強調色只用於目前選中狀態
- [ ] #5 頂列按鈕拿掉個別外框改以間距分組；左側檢視與大綱面板不再是卡片外框
- [ ] #6 規格新增 §34 / UXR-050，B/F 瀏覽器測試，pnpm verify:iteration exit 0
- [ ] #7 截圖以繁中為主，另英文寬版、窄版各一，深淺色都有
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #65 merged. Linux CI green on 6d31c42 (build, unit, browser, Cloudflare). macOS portability never ran: GitHub could not acquire a macOS arm64 runner 5 times; Scott approved merging without it. Follow-ups in the PR: halo kept within 24px to avoid a seam at the viewport edge; phone head note gives way so row count is font-independent; PR browser job timeout 15→20 min. Pre-existing flakes seen: DRF-001, FLD-004-F (slow runner).
<!-- SECTION:NOTES:END -->
