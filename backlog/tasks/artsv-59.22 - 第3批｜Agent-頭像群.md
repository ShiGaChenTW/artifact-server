---
id: ARTSV-59.22
title: 第3批｜Agent 頭像群
status: Done
assignee: []
created_date: '2026-12-10T23:14:49Z'
updated_date: '2026-12-11T04:51:33Z'
labels:
  - batch-3
dependencies: []
references:
  - https://21st.dev/@ozantekin/components/avatar-group-with-tooltip
parent_task_id: ARTSV-59
priority: low
ordinal: 121000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#1692 Avatar Group with Tooltip。presence-avatar 只有單一頭像。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 多個 Agent 時顯示重疊頭像群，hover 與鍵盤聚焦顯示名稱
- [x] #2 在線光環狀態保留
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Batch 3：PresenceAvatarGroup（role=group，-6px 重疊 + paper 外框），超過 4 個收成 +N（Tooltip 與 aria-label 列出名稱）；個別頭像 hover／focus 開 popover，光環 data-presence-ring 保留。測試：artsv-59-batch3 ARTSV-59.22（6 個真實連線 agent）、prs-006。

verify:iteration（commit 5c0dcd4，PR #71）：exit=0，browser 181 passed (7.5m)。之後只改了 CSS（兩個橫幅的側邊色條改成整圈淡色邊框），重建後 ARV-008/UXR-032/UXR-029 6 passed。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
