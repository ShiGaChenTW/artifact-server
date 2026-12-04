---
id: ARTSV-11
title: 介面改版：方向 B 工作台（資訊架構＋視覺）
status: In Progress
assignee:
  - '@claude'
created_date: '2026-11-30T05:23:45Z'
labels:
  - ui-redesign
dependencies: []
references:
  - >-
    /Users/scottchen/Documents/-Inbox/2026-11-30_proposal_ui-ux-redesign/README.md
priority: high
type: enhancement
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
依 2026-11-30 規劃報告，把網頁介面改成方向 B「工作台」：近黑畫布、1px 細線、白色小膠囊為唯一主要動作、綠色只當狀態點、留言寫在頁邊；並套用報告中三方向共用的新資訊架構（收件匣首頁、閱讀頁單一工具列、合併模式開關、設定分區）。Scott 於 2026-11-30 選定 B。ARTSV-6.10、7.10 UAT 仍在現版簽核，不受本單影響。每個子單是可獨立合併的 PR，結束都跑 pnpm verify:iteration。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 六個子單（主題層、外殼與導覽、閱讀審閱、收件匣、檔案庫、白板 token）都已合併進 main
- [ ] #2 改變使用者可見結構的行為都同步改寫產品規格與 conformance ledger，並有帶需求編號的 B/F 瀏覽器測試與證據
- [ ] #3 新的 UAT 清單由 Scott 簽核
<!-- AC:END -->
