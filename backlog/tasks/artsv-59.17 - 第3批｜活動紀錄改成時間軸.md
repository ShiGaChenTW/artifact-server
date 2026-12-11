---
id: ARTSV-59.17
title: 第3批｜活動紀錄改成時間軸
status: In Progress
assignee: []
created_date: '2026-12-10T23:14:42Z'
updated_date: '2026-12-11T03:23:36Z'
labels:
  - batch-3
dependencies: []
references:
  - https://21st.dev/@olewandowski1/components/timeline-3
parent_task_id: ARTSV-59
priority: low
ordinal: 116000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#28340 Activity Timeline。dashboard-activity 只有一行可展開。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 依今天／昨天／更早分組，每列頭像＋動作＋時間
- [x] #2 既有活動摺疊行為保留或有等價替代
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Batch 3：dashboard-activity 依讀者本地日曆分今天／昨天／更早（h3），每列 頭像＋動作＋時間；連續同類活動仍摺疊成可展開的一列（摘要列也帶頭像與時間）。UXR-001-B 斷言改為 summary 非 list-item。測試：artsv-59-batch3 ARTSV-59.16 ARTSV-59.17。
<!-- SECTION:NOTES:END -->
