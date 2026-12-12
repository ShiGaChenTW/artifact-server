---
id: ARTSV-61.6
title: 驗證品牌統一並交 Scott 驗收
status: To Do
assignee: []
created_date: '2026-12-12T12:01:00Z'
labels:
  - design
  - uat
dependencies:
  - ARTSV-61.2
  - ARTSV-61.5
parent_task_id: ARTSV-61
priority: medium
ordinal: 130000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
官網與產品並排截圖比對品牌一致性，跑完整驗證，交 Scott 看。官網部署（wrangler deploy）等 Scott 指示。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 官網與產品在亮暗兩種模式下主色、中性色、字體、圓角一致（並排截圖）
- [ ] #2 pnpm verify:iteration 通過
- [ ] #3 Scott 驗收簽核
<!-- AC:END -->
