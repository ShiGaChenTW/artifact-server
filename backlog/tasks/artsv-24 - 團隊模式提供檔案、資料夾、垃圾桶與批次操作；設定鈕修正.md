---
id: ARTSV-24
title: 團隊模式提供檔案、資料夾、垃圾桶與批次操作；設定鈕修正
status: Done
assignee: []
created_date: '2026-12-01T17:35:15Z'
updated_date: '2026-12-01T18:16:54Z'
labels:
  - enhancement
dependencies: []
priority: high
ordinal: 61000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-02 要求。團隊模式（start-compact，同樣是 SQLite 本機執行環境）原本只在 local_owner 開啟資料夾、垃圾桶、檔案總覽、批次與跨專案移動（create-local-runtime.ts foldersAvailable）。改為 SQLite 執行環境一律提供；連結資料夾仍只在 local_owner。權限沿用 requireArtifactListing / requireArtifactManagement。另修：在專案頁（/review/settings/projects）按頂列「設定」沒反應，因為它連到同一頁；改連 MCP 設定頁。規格 file-management-spec.md 第 3 節、ledger FOV-005、UXR-022 補述。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Normal: 團隊模式頂列有「檔案」，能建立資料夾、移動、移到垃圾桶並復原；設定鈕在專案頁會打開 MCP 設定
- [x] #2 Hostile: 團隊模式沒有連結資料夾；不支援這些功能的執行環境（fileManagement 關閉）不顯示任何入口；沒有管理權限的 API 金鑰不能搬移或刪除
<!-- AC:END -->
