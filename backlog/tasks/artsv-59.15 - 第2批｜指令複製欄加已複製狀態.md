---
id: ARTSV-59.15
title: 第2批｜指令複製欄加已複製狀態
status: Done
assignee: []
created_date: '2026-12-10T23:14:39Z'
updated_date: '2026-12-11T04:51:33Z'
labels:
  - batch-2
dependencies: []
references:
  - https://21st.dev/@pmalay694/components/copy-button
parent_task_id: ARTSV-59
priority: low
ordinal: 114000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#46703 Copy Button。settings-mcp 的指令複製按鈕沒有回饋。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 新增共用複製按鈕：複製後圖示變勾、約 2 秒還原
- [x] #2 settings-mcp 與分享面板的複製改用
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
ui/copy-button：CopyButton + useCopyText，成功後圖示變勾 2 秒還原，失敗回報 onError。settings-mcp 與分享對話框改用（剪貼簿不可用時顯示在地化訊息）。CMT-017 驗證 2 秒內還原。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
