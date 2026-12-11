---
id: ARTSV-59.20
title: 第3批｜確認對話框對照 Alert Dialog
status: Done
assignee: []
created_date: '2026-12-10T23:14:46Z'
updated_date: '2026-12-11T04:51:33Z'
labels:
  - batch-3
dependencies: []
references:
  - https://21st.dev/@shadcn/components/alert-dialog
parent_task_id: ARTSV-59
priority: low
ordinal: 119000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#702 shadcn Alert Dialog。ConfirmDialog 已用 ui/dialog。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 取消在左、危險按鈕在右，標題寫出動作與數量
- [x] #2 role=alertdialog，焦點預設在取消
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Batch 3：ConfirmDialog 改用 base-ui AlertDialog（role=alertdialog），initialFocus 在取消，取消在左、動作在右；標題寫出動作與對象（rotateTitle/revokeTitle/deactivateTitle 帶名稱）。測試：uxr-032 UXR-032-B、frontend-mvp。

verify:iteration（commit 5c0dcd4，PR #71）：exit=0，browser 181 passed (7.5m)。之後只改了 CSS（兩個橫幅的側邊色條改成整圈淡色邊框），重建後 ARV-008/UXR-032/UXR-029 6 passed。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
