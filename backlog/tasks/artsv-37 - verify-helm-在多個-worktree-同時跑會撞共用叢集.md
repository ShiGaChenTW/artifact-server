---
id: ARTSV-37
title: verify:helm 在多個 worktree 同時跑會撞共用叢集
status: To Do
assignee: []
created_date: '2026-12-03T03:13:52Z'
labels:
  - testing
dependencies: []
priority: low
ordinal: 86000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
2026-12-03 平行 worker 同時跑 verify:iteration 時，test:helm 在共用本機叢集上撞名，出現 secrets "artifact-server-runtime" already exists 和 namespaces "artifact-server" not found。目前靠人工錯開時間。helm 測試應使用每次執行唯一的 namespace／release 名稱，或在叢集上加鎖。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 兩個 worktree 同時跑 verify:helm 都會通過
- [ ] #2 測試結束後清掉自己的 namespace，不影響別人
<!-- AC:END -->
