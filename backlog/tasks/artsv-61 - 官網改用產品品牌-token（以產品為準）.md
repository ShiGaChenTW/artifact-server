---
id: ARTSV-61
title: 官網改用產品品牌 token（以產品為準）
status: Done
assignee: []
created_date: '2026-12-12T12:00:52Z'
updated_date: '2026-12-12T14:13:26Z'
labels:
  - design
  - site
dependencies: []
priority: medium
ordinal: 124000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
官網 apps/site 和產品 apps/web 現在長得不一樣：官網是紫色主色、洋紅灰中性色、Atkinson 字體、方角；產品預設 reader 主題是藍色 #176087、藍灰中性色、Source Sans 3 內文加 Noticia Text 標題、6px 與 4px 圓角。訪客在官網看到的和裝好後打開的不一致。Scott 決定以產品為準（2026-12-12）。範圍只限品牌層：主色、中性色、狀態色、字體、圓角。字級、間距、元件樣式兩邊各自保留；產品的 borderloop 主題是使用者偏好，不共用。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 主色、中性色、狀態色、字體、圓角只在一份共用檔定義，官網和產品都引用它
- [x] #2 官網亮色與深色模式的文字對比都達 WCAG AA
- [x] #3 產品畫面不因此改變外觀
- [x] #4 pnpm verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
61.1–61.6 全部完成，PR #74 合併為 23a5d49，Scott 2026-12-12 驗收通過。
<!-- SECTION:NOTES:END -->
