---
id: ARTSV-42
title: 網頁加資料夾歸檔與解除歸檔入口
status: Done
assignee: []
created_date: '2026-12-03T10:08:50Z'
updated_date: '2026-12-03T19:41:12Z'
labels:
  - web
dependencies: []
priority: medium
ordinal: 91000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
ARTSV-18.6 回報：資料夾整包歸檔目前只能用 HTTP、MCP、CLI，網頁沒有入口。Scott 2026-12-02 定案檔案和資料夾都可以歸檔，所以網頁要補：檔案頁資料夾樹或資料夾選單的「歸檔資料夾」「解除歸檔」，有權限才顯示，可復原動作用「復原」提示，失敗白話說明（派工中、超過 10,000 個檔案、上層已歸檔）。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 檔案頁可以歸檔與解除歸檔資料夾，有復原提示
- [x] #2 沒有管理權限或沒有歸檔能力時不顯示
- [x] #3 瀏覽器測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #54 merged (2026-12-04). UXR-039 / spec §23: Files folder tree ⋯ menu archives and unarchives folders with Undo; hidden without manage permission, archive capability or when the project is archived; DISPATCH_HELD, ARCHIVE_TOO_LARGE, FOLDER_ARCHIVED and others in plain zh/en. No backend change.
<!-- SECTION:NOTES:END -->
