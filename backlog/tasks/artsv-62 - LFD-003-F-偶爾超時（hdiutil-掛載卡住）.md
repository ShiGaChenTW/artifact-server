---
id: ARTSV-62
title: LFD-003-F 偶爾超時（hdiutil 掛載卡住）
status: To Do
assignee: []
created_date: '2026-12-12T12:44:43Z'
labels:
  - test
  - flake
dependencies: []
priority: medium
ordinal: 131000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/conformance/lfd-003-scanner-safety.test.ts 的 LFD-003-F 偶爾跑滿 60 秒，afterEach 的 server.stop 再超過 10 秒 hook 逾時。2026-12-12 在 ARTSV-61 的 verify:iteration（test:coverage）失敗一次；單跑 9 次失敗 1 次（61 秒）。測試用 hdiutil create/attach/detach 掛載 1MB 磁碟映像模擬其他裝置，macOS 上這些指令偶爾會卡住。分支對 main 沒有 src 差異，屬既有問題。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 找出卡住的步驟（逐步計時或斷言）
- [ ] #2 hdiutil 指令有逾時與失敗時的退路，測試不再因掛載卡住而失敗
- [ ] #3 單跑 30 次全過
<!-- AC:END -->
