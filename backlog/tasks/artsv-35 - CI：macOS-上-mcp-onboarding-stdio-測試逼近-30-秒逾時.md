---
id: ARTSV-35
title: CI：macOS 上 mcp-onboarding stdio 測試逼近 30 秒逾時
status: Done
assignee: []
created_date: '2026-12-03T01:41:14Z'
updated_date: '2026-12-03T22:28:38Z'
labels:
  - bug
dependencies: []
priority: medium
ordinal: 84000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/cli/mcp-onboarding.test.ts「stdio reuses one service and preserves modern discovery」在 macOS runner 上的耗時：run 46901926792 18.7s、46991077040 19.3s、47001010079 23.3s、PR #31 run 47003568901 30.1s 逾時。本機約 6.3s。查明 macOS runner 上慢在哪裡（啟動、平行負載、MCP discovery），不准放寬逾時或跳過。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 找出 macOS 上的耗時來源並寫進 notes 或 project/performance/FINDINGS.md
- [x] #2 macOS portability 連續三次在 main 上通過，這條測試耗時低於 20 秒
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #49 merged (MERGED ede33b0). Cause: every CLI process loaded the full server runtime (~0.7s) and modern MCP stdio spawns a disposable probe process (7 CLI processes in the test). MCP commands now load only the onboarding module: local 5.5s→3.0s alone, 9.7s→5.0s in parallel. AC#2 waits for three macOS runs on main that get a runner.

2026-12-04 macOS portability runs after PR #49, stdio reuses one service: 16.8s (PR #52), 8.4s (PR #53), 8.7s (PR #54), all under 20s. These ran on PR branches; main runs had been cancelled while queued because each new main push supersedes the pending one. Next: three main runs without intervening pushes. Also PR #53 (be3d5a1) added SQLite busy timeouts to test connections after ARV-004-F hit database is locked on CI.

2026-12-04 main macOS portability: runs 47200916931, 47207633409, 47214671600 all success; stdio reuses one service 5.6s, 15.6s, 9.2s (< 20s). Runs 47204625433 and 47210905758 in between were cancelled after 15 min queued with no runner (0 steps), not test failures, so no macOS test failure occurred on main since PR #49.
<!-- SECTION:NOTES:END -->
