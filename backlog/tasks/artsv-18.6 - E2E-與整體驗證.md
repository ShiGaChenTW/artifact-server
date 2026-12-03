---
id: ARTSV-18.6
title: E2E 與整體驗證
status: Done
assignee: []
created_date: '2026-12-02T14:18:48Z'
updated_date: '2026-12-03T10:56:55Z'
labels: []
dependencies:
  - ARTSV-18.5
parent_task_id: ARTSV-18
priority: high
ordinal: 71000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 E2E 涵蓋歸檔、解除歸檔、跨專案移入，版本與留言一起帶走
- [ ] #2 verify:iteration 通過，ledger 條目附證據
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
從 18.3 轉來：ARV-004 需在 Git 歷史開啟的環境證明已歸檔檔案仍能發 clone token、鏡像不變。

PR #45 merged as 2af20b6 (2026-12-03). ARV-001–008 and PST-001–004 verified; ARV-008-B locator fix landed first in #47.
<!-- SECTION:NOTES:END -->
