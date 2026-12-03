---
id: ARTSV-41
title: 垃圾桶項目回傳操作者顯示名稱
status: Done
assignee: []
created_date: '2026-12-03T08:52:05Z'
updated_date: '2026-12-03T16:11:13Z'
labels:
  - api
dependencies: []
priority: low
ordinal: 90000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
B2（ARTSV-34.3）回報：/api/v1/members 只開放給管理員，一般成員在垃圾桶看別人刪的項目只顯示「未知成員」，API 金鑰或本機 token 刪的也一樣。後端 trash item 加 trashedByName（成員顯示名稱；API 金鑰顯示金鑰名稱），前端改用它。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 一般成員在垃圾桶看到操作者名稱
- [x] #2 API 金鑰刪的項目顯示金鑰名稱，不洩漏金鑰內容
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #48 merged (MERGED 44c0c86, 2026-12-04). trashedByName over HTTP/MCP/CLI (UXR-037): member name, service key name (no secret), Local for local token, null → 未知成員. Non-admin proof is at API level; no browser test for the non-admin view.
<!-- SECTION:NOTES:END -->
