---
id: ARTSV-21
title: 檔案說明：短說明、長說明、資訊面板與請 Agent 補說明
status: Done
assignee: []
created_date: '2026-12-01T08:47:05Z'
updated_date: '2026-12-02T14:22:55Z'
labels:
  - artifacts
dependencies: []
references:
  - project/prototypes/artifact-server-ui-flow.fig
priority: medium
type: enhancement
ordinal: 59000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-01。檔案加兩個說明欄位：短說明（≤30 字，列表與動作列顯示，搜尋會比對）與長說明（≤200 字，只在資訊面板顯示）。掛在檔案上，記錄寫於哪個版本、由誰寫；有新版本時提示可能過時（請 Agent 更新／仍然適用）。上傳時 Agent 可帶說明（MCP 與 CLI 加選填欄位，skill 指示填寫）；沒有說明時「請 Agent 補說明」走現有派工機制，伺服器不接 AI 模型。動作列加「資訊」（快捷鍵 I）打開右側面板。原型：第 1、10、13、14 張。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 規格與 ledger 條目定義欄位、長度上限、版本關聯與權限
- [x] #2 上傳與編輯說明經 HTTP、MCP、CLI 一致；超過字數被拒
- [x] #3 列表顯示短說明、資訊面板顯示長說明與過時提示；請 Agent 補說明建立派工並回填
- [x] #4 正常與失敗測試通過，verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-02 規格：project/spec/file-descriptions-spec.md，ledger DSC-001~004（local）。照資料夾的做法只做 SQLite 本機 port；請 Agent 補說明走 DSP 派工，伺服器不接模型。分三段實作：伺服器（模型、SQLite、HTTP）→ MCP/CLI/發布/skill → 網頁。

2026-12-02 實作完成：伺服器（829e858）、網頁（89caf0d）、MCP/CLI/發布/skill（983de60）。verify:iteration exit 0（local-foundation 419/419、browser 127/127），DSC-001~004 verified。未做：快捷鍵說明與指令選單沒列 I；審閱目錄沒顯示短說明；中文字樣沒有測試；/api/v1/session 沒有獨立的 descriptions 旗標（網頁用 capabilities.folders 判斷）；只有發布權、沒有管理權的金鑰發布時說明會被拒，回 descriptionError。

2026-12-02 PR #25 合併（17195fd）。CI 的 Linux 檢查都通過，macOS portability 排不到機器，依 Scott 12-01 規則合併。

2026-12-02 PR #25 合併（17195fd）。
<!-- SECTION:NOTES:END -->
