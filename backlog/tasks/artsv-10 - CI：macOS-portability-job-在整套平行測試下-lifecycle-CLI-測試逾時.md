---
id: ARTSV-10
title: CI：macOS portability job 在整套平行測試下 lifecycle CLI 測試逾時
status: Done
assignee: []
created_date: '2026-11-27T18:44:05Z'
updated_date: '2026-12-02T14:16:50Z'
labels: []
dependencies:
  - ARTSV-9
priority: medium
type: bug
ordinal: 50000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PR #4（ARTSV-9）把 macOS job 從已停用的 macos-14 改成 macos-15 後，第一次跑完（run 46006158547）：115 個測試檔 114 通過，tests/cli/lifecycle-cli.test.ts 的 foundation: initialization… 在 30 s 逾時；本機 M5 Max 單獨跑 5.5 s，Linux CI 通過。重跑因 GitHub macOS arm64 容量不足、15 分鐘排不到機器而取消。推測是 3 核 runner 上整套平行測試造成的負載。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 在 macOS CI 上確認逾時原因（負載或真的慢），結論寫進 project/performance/FINDINGS.md 或票的 notes
- [x] #2 macOS portability job 在 main 上通過，且不靠放寬測試逾時或跳過測試
- [x] #3 若 macOS arm64 容量長期不足，記錄替代方案（例如 macos-15-intel）與取捨
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-11-28：main push 的 run 46051581432 macOS 有取得 runner，但整個 job 超過 timeout-minutes: 12 被取消（前一次 PR run 是 8.5 分鐘跑到 lifecycle-cli 逾時）。兩次都指向 macOS runner 上整套測試太慢；處理時要一併檢討 job 的 12 分鐘上限與 vitest worker 數。

2026-11-28：結論是 job 時間預算不夠，不是測試失敗。run 46051581432 的 pnpm check 在 9m15s 內通過（115/115 測試檔），之後 pnpm cache 冷啟動多出約 2 分鐘安裝，加上 cache save，超過 12 分鐘上限。PR #5 把 job 上限改成 20 分鐘，測試逾時不變。lifecycle-cli 30 s 逾時目前只出現過一次，列為剩下的風險。

2026-11-28：PR #5 依 Scott 指示合併（f95caef），尚未有 CI 結果（Actions 停用）；AC2 待 Actions 恢復後確認。

2026-11-29 合併後 main（6aab1c1）手動觸發 CI full：run 46164171996 通過，含 macOS portability 與 Full / Linux iteration gate；Security Scanning run 46164174840 通過。先前 Actions 一度回報停用，已自行恢復。

2026-12-02（PM 整理）：
- AC #2：main 上 macOS portability 有通過的紀錄：run 46164171996（11-28 16:15–16:25 UTC，約 10.5 分鐘），最後一次通過是 run 46229217294（11-29）。測試逾時沒有放寬，job 上限是 20 分鐘。
- 之後的狀況：12-01 到 12-02 main 上的 push run，macOS job 幾乎都是 cancelled。查 run 46884163904、46878734098，兩個 job 都沒有 runner_name，約 15 分鐘後被取消，表示排不到 macos-15 機器，不是測試失敗或太慢。
- AC #3 替代方案與取捨：
  (a) 維持 macos-15，排不到機器就在其他檢查通過時照常合併（Scott 12-01 已同意，目前採用）。代價：macOS 回歸可能隔幾天才被發現。
  (b) 改用 macos-15-intel：可能比較好排到機器，但跑的是 x86，不是 Scott 實際用的 Apple Silicon，原生模組與鑰匙圈行為不一定相同，速度也比較慢，可能要重估 20 分鐘上限。
  (c) 在 Scott 的 Mac 上架 self-hosted runner：硬體和實際使用環境一致，但 fork 的 PR 可以在本機執行程式，有安全風險，還要維護 runner。不建議。
  建議維持 (a)；如果 macOS 連續一週都排不到機器，再用 workflow_dispatch 手動補跑一次。
<!-- SECTION:NOTES:END -->
