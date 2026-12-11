---
id: ARTSV-59.3
title: 第1批｜新增 ui/dropdown-menu，更多選單與閱讀器選單改用
status: Done
assignee: []
created_date: '2026-12-10T23:14:23Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-1
dependencies: []
references:
  - https://21st.dev/@shadcn/components/dropdown-menu
parent_task_id: ARTSV-59
priority: high
ordinal: 102000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#1574 shadcn Dropdown Menu。審閱頁 ··· 與頂部列閱讀器選單目前手寫。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 新增 components/ui/dropdown-menu.tsx（base-ui Menu），支援圖示、快捷鍵欄、分隔線
- [x] #2 ··· 選單與閱讀器選單改用，方向鍵、Enter、Esc 可操作
- [x] #3 既有相關瀏覽器測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
commit 33f6fce。DropdownMenu 預設 modal=false（照舊 popover 行為，否則遮罩擋住頁面點擊）；Open raw 點完會關閉。驗證：frontend-mvp、uxr-022、uxr-030、uxr-042、prs-006

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
