---
id: ARTSV-61.2
title: 產品改用共用品牌 token
status: To Do
assignee: []
created_date: '2026-12-12T12:00:55Z'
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
- [ ] #1 reader 主題的品牌層變數都來自共用檔，不再寫死值
- [ ] #2 產品亮暗兩種模式畫面與改前一致（截圖比對）
- [ ] #3 瀏覽器測試與 conformance 全過
<!-- AC:END -->
