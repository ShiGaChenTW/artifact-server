---
id: ARTSV-6.8
title: 完整 verify:iteration、code review、合併改版
status: Done
assignee: []
created_date: '2026-11-25T13:19:00Z'
updated_date: '2026-11-29T05:27:12Z'
labels: []
dependencies:
  - ARTSV-6.3
  - ARTSV-6.4
  - ARTSV-6.5
  - ARTSV-6.10
parent_task_id: ARTSV-6
priority: high
ordinal: 32000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
在有 Docker 的環境跑完整 pnpm verify:iteration，並把 pnpm test、test:web 寫出的 evidence JSON 一起 commit。Code review 重點是 review-app.tsx 的快捷鍵、抽屜狀態、inspector 搬進抽屜。合併前注意 dependabot #99（motion 14）是否已合併，若有要重跑測試。改版合併前不要開其他動審閱頁的分支。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 pnpm verify:iteration 通過，證據已 commit
- [x] #2 code review 的問題已處理
- [x] #3 PR 已合併進 main
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-11-25 完整 pnpm verify:iteration 通過（exit 0，含 Docker、MinIO、Postgres、Keycloak、Helm、Pulumi 步驟），瀏覽器 66/66。UXR-009～011 已標為 verified 並附 browser.json 證據。待 code review 與合併。

2026-11-28：Scott 指示不等 UAT 與 CI，PR #3 直接合併進 main（cb33bbf）。GitHub Actions 當時被停用，合併後 main 尚無 CI；code review 與合併後 verify:iteration 未做；6.10、7.10 UAT 仍未簽核。

2026-11-29 code review（標準與規格兩軸，範圍 d61e807...1c420b2）找到三項已確認的問題，修在 fix/artsv-6.8-review-findings（86a6213）：(1) 焦點在可捲動的白板大綱、留言狀態或抽屜時，方向鍵會切換 artifact，改成交給瀏覽器捲動（UXR-011-F、UXR-014-F）；(2) 桌面白板模式下，留言按鈕、C、Escape、關閉鈕都無法收起留言欄，改成可收起、預設仍展開（UXR-009-B、UXR-016-B）；(3) 送進 artifact iframe 的 annotations 含留言內文與狀態（postMessage 目標為 *），改成只送 threadId 與 anchor（UXR-017-F）。三項各有瀏覽器測試，未修時失敗、修正後通過。合併後 pnpm verify:iteration exit 0，evidence 已 commit。未修（記錄於此）：Ctrl+滾輪縮放在同一批訊息內會掉步；BoardConnections 每幀 querySelectorAll 的 rAF 迴圈；760px 斷點含 760 本身（規格寫 below 760）。

2026-11-29 PR #8 合併進 main（d1eb63f），PR CI 9 項全過。
<!-- SECTION:NOTES:END -->
