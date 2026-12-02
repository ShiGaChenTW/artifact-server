---
id: ARTSV-18.1
title: 規格與 ledger：檔案與資料夾歸檔、專案狀態
status: Done
assignee: []
created_date: '2026-12-02T14:18:44Z'
updated_date: '2026-12-02T21:03:53Z'
labels: []
dependencies: []
parent_task_id: ARTSV-18
priority: high
ordinal: 66000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
依 ARTSV-18 notes 的 Scott 定案，在產品規格與 conformance.yml 寫出歸檔需求（ID 前綴 ARC-）與專案狀態需求，每條都有 -B/-F。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 規格寫清楚歸檔與垃圾桶、專案歸檔的差異、可見範圍、寫入拒絕、還原、與垃圾桶交互作用
- [x] #2 ledger 新條目都是 specified，並有 behavior/failure ID
- [x] #3 專案狀態四種的計算規則只用伺服器已記錄的資料；需要新紀錄（例如「看過」）時寫明
- [x] #4 verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-03 PR #27 合併。需求 ID 用 ARV-001..008、PST-001..004（ARC- 已被架構條目占用）。Scott 同意第 12 節 1–9 全照規格。macOS 檢查排不到機器被取消，依 12-01 規則合併。
<!-- SECTION:NOTES:END -->
