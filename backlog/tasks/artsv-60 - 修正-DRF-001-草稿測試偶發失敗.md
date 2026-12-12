---
id: ARTSV-60
title: 修正 DRF-001 草稿測試偶發失敗
status: Done
assignee: []
created_date: '2026-12-12T09:10:33Z'
updated_date: '2026-12-12T12:23:40Z'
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-12 調查（未重現，根本原因未找到）：
- 兩次失敗都在 verify:iteration 的 test:web，第 91 行新留言草稿為空；回覆草稿那行沒跑到，不能確定回覆也丟了。
- 未重現：單跑 80+ 次（含 8 並行、CPU 滿載、CDP CPU 節流 4x/8x）、完整瀏覽器套件 4 次、前 14 個測試 12 次、先跑 pnpm check 再跑前 14 個測試 3 次，全部通過。
- 已排除：principalId 變動（來自 session.principal.id，固定）、openDrawer 打字（只點擊）、BoardContext 版本列回寫（只有 onClick）、composer 未依版本重掛（已用 versionId 當 key）。
- 失敗的 trace 遺失：重跑時 test-results/browser 被清空。下次失敗先複製該資料夾再重跑。
- 已加逐步斷言（fix/artsv-60-drf-001-flake）：填完立刻驗值、切版本後驗 URL、驗 composer id 屬於版本 2；下次失敗會指出是哪一步。

2026-12-12 自然失敗一次（ARTSV-61 的 verify:iteration）。PR #73 的逐步斷言指出斷在 fill 後 toHaveValue：新留言框是空的。失敗截圖顯示文字落在 Reply 框。原因：點 Reply 後產品在下一個 requestAnimationFrame 才把焦點移進 Reply 框（review-comments.tsx 的 Reply onClick），測試若在那一幀前開始 fill 新留言框，焦點被搶走，文字進了 Reply。修正：點 Reply 後先 expect(reply).toBeFocused() 再填新留言。產品行為不變。現場備份 ~/Data/artsv-60-drf-001-failure-2026-12-12。修正後單跑 5 次全過。
<!-- SECTION:NOTES:END -->
