---
id: ARTSV-18.3
title: 歸檔操作：HTTP、MCP、CLI
status: Done
assignee: []
created_date: '2026-12-02T14:18:46Z'
updated_date: '2026-12-03T03:25:42Z'
labels: []
dependencies:
  - ARTSV-18.2
parent_task_id: ARTSV-18
priority: medium
ordinal: 68000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 三個介面提供相同的歸檔、解除歸檔、列出已歸檔，錯誤碼一致
- [ ] #2 正常與失敗測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-03 Scott 同意：已歸檔檔案在建立上傳（artifact_create_upload／HTTP 建立上傳）時就拒絕，不要等到 commit。

PR #38。PM 決定：create-upload 的 artifactId 維持選填；MCP artifact_list 未歸檔不帶 archive 欄位；ARV-004 clone token 證明移到 18.6。

PR #38 merged. ARV-001、ARV-005 verified；ARV-006 behavior_verified（前端部分等 18.5）；ARV-002 等 18.4；ARV-004 等 18.6。
<!-- SECTION:NOTES:END -->
