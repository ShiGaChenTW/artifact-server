---
id: ARTSV-18.2
title: 歸檔核心與持久層（SQLite）
status: To Do
assignee: []
created_date: '2026-12-02T14:18:45Z'
updated_date: '2026-12-02T21:03:53Z'
labels: []
dependencies:
  - ARTSV-18.1
parent_task_id: ARTSV-18
priority: high
ordinal: 67000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 core 與 application service 實作歸檔/解除歸檔，含資料夾群組
- [ ] #2 SQLite 與 Postgres 都有遷移與測試，寫入拒絕在服務層
- [ ] #3 正常與失敗測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-03 PM：範圍只做 SQLite。資料夾、垃圾桶、檔案總覽目前也只有 SQLite，Postgres 等之後另開單。
這張要一起修改受影響的現有需求（archive-spec.md 第 13 節）：FOV-001、ART-009、DSH-001、TRS-002、FLD-001-F、FLD-002、FLD-004-F、DSH-008。這些需求的行為、測試和 ledger 文字要和 ARV 條目一起改。
規格依據：project/spec/archive-spec.md；ledger 條目 ARV-001..008、PST-001（version_views 表）。
<!-- SECTION:NOTES:END -->
