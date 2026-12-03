---
id: ARTSV-18.4
title: 專案摘要 API：專案列表與狀態條件
status: Done
assignee: []
created_date: '2026-12-02T14:18:46Z'
updated_date: '2026-12-03T07:30:49Z'
labels: []
dependencies:
  - ARTSV-18.1
parent_task_id: ARTSV-18
priority: medium
ordinal: 69000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 回傳專案狀態與狀態條件數字（Artifact/版本、最後發布、未解決留言串、派工、Git 歷史、已歸檔檔案）
- [x] #2 數字與各單項 API 一致的測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #39（schema 19，新增 version_views）。PM 決定：無身分 401 AUTHENTICATION_REQUIRED、非人類成員 403；Git 未設定回 disabled；本機 API token 是服務帳號，留言不算人看過；MCP/CLI 不公告 projectSummaries；Review 頁記錄瀏覽另開小 PR（等 #37），PST-001 暫維持 implementing。正式版更新到 schema 19 前先備份。

PR #39 merged（CI 全綠含 macOS）。剩 Review 頁記錄瀏覽的小 PR（等 #37），之後 PST-001 才能 verified、本任務才結案。

PR #42 merged：Review 頁記錄版本瀏覽，PST-001 verified。
<!-- SECTION:NOTES:END -->
