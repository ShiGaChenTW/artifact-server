---
id: ARTSV-33
title: 閱讀模式改用白板底板：紙卡、寬度、縮放、浮動目錄
status: Done
assignee: []
created_date: '2026-12-03T00:20:20Z'
updated_date: '2026-12-03T01:26:34Z'
labels:
  - review
dependencies: []
priority: high
ordinal: 75000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-03（附截圖：閱讀模式目前是整片深色舞台、文件全寬鋪滿）：閱讀模式也要走白板的做法。
定案範圍：閱讀模式改用白板引擎（ARTSV-7.3）的底板與文件呈現——格線底板、置中的文件紙卡、文件寬度選擇、縮放與平移、浮動目錄卡。
不做：留言卡、錨點連線、留言狀態卡（這些仍只屬於白板審閱模式）；閱讀模式的留言照舊在右側抽屜。
兩個模式外觀一致，只差有沒有審閱層。閱讀模式的「排版／原始碼」切換、鍵盤快捷鍵、全螢幕、標註切換都保留。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 閱讀模式顯示格線底板與置中文件紙卡，淺深主題、Reader 與其他配色都正確
- [x] #2 文件寬度選擇、縮放、平移、置中與適合視窗可用，行為與白板模式一致並共用同一套程式
- [x] #3 紙卡頂端與上方 UI 至少留約 24px 可見間距，置中、適合視窗、縮放、展開脈絡列後都成立（桌機與窄版）
- [x] #4 文件最大顯示寬度依各寬度模式設計並寫進規格；超過上限時置中只加寬兩側；1440、1920、2560 截圖檢查
- [x] #5 浮動目錄卡可用，不顯示留言卡與連線；留言仍在右側抽屜
- [x] #6 排版／原始碼切換、快捷鍵、全螢幕、標註切換照舊；規格與 ledger 更新，瀏覽器測試與 verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-03 PR #32 合併，CI 全部通過（含 macOS）。新增 UXR-030（verified）。窄模式上限 840 經 Scott 同意。DESIGN.md 更新併入 ARTSV-34.1。
<!-- SECTION:NOTES:END -->
