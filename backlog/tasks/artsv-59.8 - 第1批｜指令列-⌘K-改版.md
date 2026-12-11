---
id: ARTSV-59.8
title: 第1批｜指令列 ⌘K 改版
status: Done
assignee: []
created_date: '2026-12-10T23:14:30Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-1
dependencies: []
references:
  - https://21st.dev/@vovalopuh13/components/command-palette
parent_task_id: ARTSV-59
priority: high
ordinal: 107000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#46285 Command Palette。目前一排平鋪文字指令。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 指令分組（導覽／動作／Artifact），每列有圖示與快捷鍵
- [x] #2 Artifact 結果有預覽區（名稱、版本、專案、更新時間）
- [x] #3 底部顯示 ↑↓ / Enter / Esc 操作提示；既有指令列測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
commit 33f6fce。Artifact 搜尋改走 /api/v1/files 取版本號，失敗退回原 artifacts 搜尋。驗證：uxr-review-refinements UXR-006-B、dsc-003

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
