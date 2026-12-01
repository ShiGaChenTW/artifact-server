---
id: ARTSV-18
title: 專案頁：專案列表、狀態條件與檔案整理工具
status: To Do
assignee: []
created_date: '2026-12-01T08:47:03Z'
updated_date: '2026-12-01T08:47:10Z'
labels:
  - projects
dependencies:
  - ARTSV-16
references:
  - project/prototypes/artifact-server-ui-flow.fig
priority: medium
type: enhancement
ordinal: 56000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-01。新頁 /review/projects：上方總數；左邊專案列表（狀態：正常／待審閱／需處理／已歸檔，Artifact、留言、最後更新）；右邊選取專案的狀態條件（Artifact/版本、最後發布、未解決留言串、已儲存、派工、Git 歷史、已歸檔檔案）與專案動作；檔案表可勾選後移到專案、歸檔、移到垃圾桶；「＋加入檔案」從其他專案移入或上傳。檔案「歸檔」是新概念（收起、可還原，不同於垃圾桶），需先寫規格。原型：第 13 張。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 規格定義檔案歸檔（與垃圾桶的差異、可見範圍、還原）並補 ledger 條目
- [ ] #2 專案列表與狀態條件數字和伺服器一致
- [ ] #3 勾選檔案可移到專案、歸檔、移到垃圾桶；加入檔案可從其他專案移入，版本與留言一起帶走
- [ ] #4 HTTP、MCP、CLI 提供相同的歸檔操作；正常與失敗測試通過，verify:iteration 通過
<!-- AC:END -->
