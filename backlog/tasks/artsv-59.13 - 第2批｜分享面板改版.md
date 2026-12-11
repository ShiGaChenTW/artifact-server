---
id: ARTSV-59.13
title: 第2批｜分享面板改版
status: Done
assignee: []
created_date: '2026-12-10T23:14:37Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-2
dependencies: []
references:
  - https://21st.dev/@uvain/components/share-file-dialog
parent_task_id: ARTSV-59
priority: medium
ordinal: 112000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#26993 Share Dialog。三條長網址小字截斷，權限分兩處。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 review-share 改成對話框：存取權限清單與連結在同一處，主連結一列網址＋複製
- [x] #2 其他連結（最新、原始檔）收進次要區塊；交給 AI Agent 區保留
- [x] #3 既有分享相關測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
分享改為置中 Dialog：主連結一列網址＋複製；存取權限兩個選項直接在面板內，變更時才出現警告與儲存/取消；最新、原始檔連結收進預設收合的「其他連結」；AI Agent 區保留。CMT-017 測試已更新並通過。黎明主題遮罩沿用原本不透明的 paper-3。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
