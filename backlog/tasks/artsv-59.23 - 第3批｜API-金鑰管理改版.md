---
id: ARTSV-59.23
title: 第3批｜API 金鑰管理改版
status: Done
assignee: []
created_date: '2026-12-10T23:14:50Z'
updated_date: '2026-12-11T04:51:33Z'
labels:
  - batch-3
dependencies: []
references:
  - https://21st.dev/@laziekiki/components/api-key-manager
parent_task_id: ARTSV-59
priority: low
ordinal: 122000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#27018 API Key Manager。settings-api-keys。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 建立後頂部顯示一次性金鑰與複製，關閉後不再顯示
- [x] #2 列表顯示名稱、範圍、建立與到期時間；撤銷有確認
- [x] #3 既有 API 金鑰測試通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Batch 3：一次性金鑰改為頁面頂部橫幅（region，建立後聚焦，CopyButton，按「I stored it」後移除，不再顯示）；表格新增 Created 欄，撤銷／輪替走 AlertDialog 確認。測試：uxr-032 UXR-032-B（新增橫幅斷言）、frontend-mvp ADM-003/004/007。

verify:iteration（commit 5c0dcd4，PR #71）：exit=0，browser 181 passed (7.5m)。之後只改了 CSS（兩個橫幅的側邊色條改成整圈淡色邊框），重建後 ARV-008/UXR-032/UXR-029 6 passed。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
