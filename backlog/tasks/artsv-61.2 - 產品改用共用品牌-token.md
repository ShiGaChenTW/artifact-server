---
id: ARTSV-61.2
title: 產品改用共用品牌 token
status: Done
assignee: []
created_date: '2026-12-12T12:00:55Z'
updated_date: '2026-12-12T12:10:13Z'
labels:
  - design
dependencies:
  - ARTSV-61.1
parent_task_id: ARTSV-61
priority: medium
ordinal: 126000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
apps/web/src/themes/reader.css 的品牌層變數改成指向共用檔，其他主題與字級間距不動。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 reader 主題的品牌層變數都來自共用檔，不再寫死值
- [x] #2 產品亮暗兩種模式畫面與改前一致（截圖比對）
- [x] #3 瀏覽器測試與 conformance 全過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
reader.css 31+24 個值改 var(--brand-*)，逐一比對等值。/review/files 亮暗各 288 個自訂屬性前後 0 差異。commit c2829c3。
<!-- SECTION:NOTES:END -->
