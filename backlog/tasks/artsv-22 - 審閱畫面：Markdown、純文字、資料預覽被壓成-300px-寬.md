---
id: ARTSV-22
title: 審閱畫面：Markdown、純文字、資料預覽被壓成 300px 寬
status: Done
assignee: []
created_date: '2026-12-01T16:30:46Z'
updated_date: '2026-12-01T17:04:41Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 60000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Review 裡 Markdown（排版／原始碼）、純文字、結構化資料預覽的外框只有內容寬度（約 300px），貼在左邊，右邊整片空白。原因：預覽包在白板容器 .as-board__content（橫向 flex）裡，HTML iframe 會伸展，但 .as-markdown-preview / .as-text-preview / .as-data-preview 沒有 flex 伸展。2026-12-02 Scott 在團隊模式開 Markdown 時發現；本機模式一樣。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Normal: 開 Markdown、純文字、資料預覽時，外框寬度等於預覽區寬度
- [x] #2 Hostile: 很短的內容（一行）也不會縮成內容寬度
<!-- AC:END -->
