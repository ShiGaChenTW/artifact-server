---
id: ARTSV-18.5
title: 前端：/review/projects 專案頁
status: Done
assignee: []
created_date: '2026-12-02T14:18:47Z'
updated_date: '2026-12-03T09:38:08Z'
labels: []
dependencies:
  - ARTSV-18.3
  - ARTSV-18.4
parent_task_id: ARTSV-18
priority: medium
ordinal: 70000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 專案列表、狀態條件、專案動作照原型第 13 張
- [x] #2 檔案表勾選後可移到專案、歸檔、移到垃圾桶；加入檔案可從其他專案移入或上傳
- [ ] #3 繁中與英文字串、瀏覽器測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
分兩階段：第一階段新專案頁（PST-004、DSH-008、本頁的 ARV-008）；第二階段 Review 唯讀橫幅（等 #37）、檔案頁顯示已歸檔（等 B2）、PST-001 前端記錄瀏覽。

PR #40 第一階段。PM 決定：DSH-008 用全期間數字、不加 window；術語統一「歸檔」（GLOSSARY 的「封存」改掉）；頂列設定先開設定的專案分頁；上傳每檔一個 Artifact；第二階段把專案頁路由併回 ReviewApp。

PR #40 merged（CI 全綠含 macOS）。PST-004、DSH-008 verified。剩第二階段：Review 唯讀橫幅（等 #37）、檔案頁顯示已歸檔（等 B2）、路由併回 ReviewApp、改用共用狀態元件（等 #35）。

第二階段 Review 部分已派（含 18.4 的 PST-001 前端、ARV-008 唯讀橫幅、專案頁路由併回 ReviewApp）。檔案頁顯示已歸檔等 B2。

PR #42 merged：Review 唯讀橫幅、專案頁路由併回 ReviewApp。剩：檔案頁顯示已歸檔（B2）、專案頁改用共用狀態元件（#35 後）。390px 畫板工具列「＋」被截，原有問題，交給後續 CSS 整理。

檔案頁顯示已歸檔由 PR #43 完成，ARV-006、ARV-008 verified。專案頁顯示已歸檔移到 ARTSV-40。
<!-- SECTION:NOTES:END -->
