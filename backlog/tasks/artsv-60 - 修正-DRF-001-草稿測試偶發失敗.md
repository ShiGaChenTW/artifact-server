---
id: ARTSV-60
title: 修正 DRF-001 草稿測試偶發失敗
status: To Do
assignee: []
created_date: '2026-12-12T09:10:33Z'
labels:
  - bug
  - test
dependencies: []
priority: medium
ordinal: 123000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
完整 verify:iteration 的瀏覽器測試中，DRF-001 約每兩到三次失敗一次（2026-12-12 四次完整驗證中失敗兩次），單獨跑都會過。兩次失敗都在 tests/browser/drf-001-draft-durability.spec.ts:91：切到版本 1 再切回版本 2 後，「Add a comment」新留言草稿變成空白；回覆草稿則保留。已排除：新留言 composer 已依版本設 key，草稿存在記憶體 Map（apps/web/src/components/comments/comment-drafts.ts）。偶發失敗會讓完整驗證不可靠。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 找出新留言草稿在切換版本後被清空的根本原因，寫在 task 備註
- [ ] #2 修正產品程式或測試（依原因而定），不靠加長等待時間
- [ ] #3 DRF-001 用 --repeat-each 20 在負載下全部通過，且完整 verify:iteration 連續兩次通過
<!-- AC:END -->
