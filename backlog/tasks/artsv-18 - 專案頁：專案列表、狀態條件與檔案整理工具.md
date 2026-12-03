---
id: ARTSV-18
title: 專案頁：專案列表、狀態條件與檔案整理工具
status: Done
assignee: []
created_date: '2026-12-01T08:47:03Z'
updated_date: '2026-12-03T15:28:00Z'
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
- [x] #1 規格定義檔案歸檔（與垃圾桶的差異、可見範圍、還原）並補 ledger 條目
- [x] #2 專案列表與狀態條件數字和伺服器一致
- [x] #3 勾選檔案可移到專案、歸檔、移到垃圾桶；加入檔案可從其他專案移入，版本與留言一起帶走
- [x] #4 HTTP、MCP、CLI 提供相同的歸檔操作；正常與失敗測試通過，verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-02 Scott 定案（PM 提問）：
- 歸檔後讀取：照常可讀。穩定網址、版本網址、公開連結都不變，只是從列表收起來。
- 歸檔後寫入：全部擋。新版本、新留言、改名、搬移都拒絕並回固定錯誤碼，要先解除歸檔。
- 範圍：檔案和資料夾都可以歸檔，資料夾整包歸檔比照垃圾桶的群組做法。
- 專案狀態：待審閱 = 最近有新版本，還沒有人留言或看過；需處理 = 有未解決的留言串；專案已歸檔就顯示已歸檔；其他是正常。
拆單：18.1 規格與 ledger → 18.2 核心與持久層 → 18.3 HTTP/MCP/CLI → 18.4 專案摘要 API → 18.5 /review/projects 頁 → 18.6 E2E 與驗證。

All subtasks 18.1–18.6 merged; #45 (2af20b6) closed the series on 2026-12-03.
<!-- SECTION:NOTES:END -->
