---
id: ARTSV-61.6
title: 驗證品牌統一並交 Scott 驗收
status: Done
assignee: []
created_date: '2026-12-12T12:01:00Z'
updated_date: '2026-12-12T14:13:19Z'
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
- [x] #1 官網與產品在亮暗兩種模式下主色、中性色、字體、圓角一致（並排截圖）
- [x] #2 pnpm verify:iteration 通過
- [x] #3 Scott 驗收簽核
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
並排截圖（官網 /docs/get-started/ 對產品 /review，亮暗）：主色、中性色、字體、圓角一致。等 verify:iteration 與 Scott 驗收；官網部署等 Scott 指示。

pnpm verify:iteration exit 0（第五次；前四次分別修了 DRF-001 焦點競態、LFD-003 hdiutil 偶發逾時開 ARTSV-62、ARTSV-59.10 選單焦點競態、OCI Dockerfile 缺 packages/brand）。browser 207 passed 1 skipped。

2026-12-12 Scott 以並排截圖驗收，簽核通過。官網部署：本機 wrangler 未登入（無 CLOUDFLARE_API_TOKEN），未部署。
<!-- SECTION:NOTES:END -->
