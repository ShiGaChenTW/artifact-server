---
id: ARTSV-59.12
title: 第2批｜頁首分頁改用 ui/tabs 底線樣式
status: Done
assignee: []
created_date: '2026-12-10T23:14:35Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-2
dependencies: []
references:
  - https://21st.dev/@cnippet-dev/components/v-tabs-2
parent_task_id: ARTSV-59
priority: medium
ordinal: 111000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#24956 Underline Tabs。選中分頁同時有底色和底線。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 ui/tabs 改寫成純底線分頁
- [x] #2 home-head（首頁／檔案）與設定分頁改用，只留一種選中強調
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
ui/tabs 改為 .as-page-tab 底線樣式，新增 TabLinks/TabLink（頁面導覽用連結、aria-current）。home-head 與設定頁改用；Reader 主題移除選中底色，只留底線。測試：artsv-59-batch2 ARTSV-59.12（dashboard、settings/mcp）。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
