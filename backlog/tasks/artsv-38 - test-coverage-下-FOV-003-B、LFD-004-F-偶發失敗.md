---
id: ARTSV-38
title: test:coverage 下 FOV-003-B、LFD-004-F 偶發失敗
status: In Progress
assignee: []
created_date: '2026-12-03T03:22:14Z'
updated_date: '2026-12-03T15:27:55Z'
labels:
  - testing
dependencies: []
priority: medium
ordinal: 87000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
2026-12-03 B4 worker 跑 verify:iteration 時，test:coverage 步驟中 FOV-003-B（效能預算）與 LFD-004-F（連結資料夾 capture，期望 sub/swapped.md refused SOURCE_MOVED）失敗；同次 pnpm test 通過、單獨重跑 4/4 通過。疑似 coverage instrumentation 拖慢造成時間預算與檔案監看競態。log：B4 worktree scratchpad verify4.log。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 找出兩者在 coverage 下失敗的原因
- [ ] #2 修測試或程式，使 test:coverage 連續 5 次通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-03 也在 CI macOS portability（PR #37 rerun，job 143985913334）看到 FOV-003-B p95 預算失敗，不只 coverage。

2026-12-03 另一個偶發：CI 瀏覽器測試 UXR-004-B（uxr-review-refinements.spec.ts:285，按 Enter 後 iframe 內 #target toBeInViewport 10 秒內 ratio 0），PR #41 第一次跑失敗、整個 workflow 重跑通過。
<!-- SECTION:NOTES:END -->
