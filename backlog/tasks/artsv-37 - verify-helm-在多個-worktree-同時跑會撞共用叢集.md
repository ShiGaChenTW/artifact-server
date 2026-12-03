---
id: ARTSV-37
title: verify:helm 在多個 worktree 同時跑會撞共用叢集
status: Done
assignee: []
created_date: '2026-12-03T03:13:52Z'
updated_date: '2026-12-03T10:25:23Z'
labels:
  - testing
dependencies: []
priority: high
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-03 升為 high：B6 回報除了 helm 撞叢集，各 worker 用來等別人跑完的迴圈會比對指令列裡的 helm/verify 字樣，而等待迴圈自己的指令列也含這些字，彼此卡住。修法要一併提供一個可靠的叢集鎖（例如 flock 鎖檔）給 verify:helm 用。

PR #46。根因：kind create cluster 改寫共用 ~/.kube/config current-context。改成每次專用 kubeconfig、namespace、release、image tag；鎖只包 kind create cluster；pnpm helm:lock-status [--wait|reap]；pnpm test:helm-parallel 手動驗證。PM 決定：鎖範圍維持只包建叢集；不支援同一 worktree 平行跑；test:helm-parallel 不進 CI。

PR #46 merged as c16b94d (2026-12-03). macOS job cancelled with no runner; all other checks green.
<!-- SECTION:NOTES:END -->
