---
id: ARTSV-40
title: UI 一致性收尾：別名、CSS 整理與殘留項目
status: In Progress
assignee: []
created_date: '2026-12-03T08:52:04Z'
updated_date: '2026-12-03T15:27:55Z'
labels:
  - web
dependencies: []
priority: medium
ordinal: 89000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
ARTSV-34 各批合併後的收尾（2026-12-03 PM 整理）：
- dashboard-page.tsx、dashboard-activity.tsx、dashboard-project-files.tsx 改用共用狀態元件，然後從 components/product.tsx 刪掉 StatePanel／ErrorPanel 別名。
- UI-44 把元件標準搬出 :root.theme-reader 主題檔、UI-45 拆分 review.css（B5 跳過，等各批合併後做）。
- 390px 畫板工具列最右邊的「＋」被截掉。
- 專案頁補「顯示已歸檔」切換（archive-spec §10）。
- 設計 hook 對 tests/browser/frontend-mvp.spec.ts:1727、1734 的 'Review Lease Font' 提醒：確認是測試假字型後加 ignore。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 repo 內沒有 StatePanel／ErrorPanel
- [ ] #2 元件規則不再限定在主題檔，review.css 依頁面拆分，Borderloop 尺寸不變
- [ ] #3 390px 畫板工具列控制項完整可見
- [ ] #4 專案頁可顯示已歸檔並有瀏覽器測試
- [ ] #5 verify:iteration 通過
<!-- AC:END -->
