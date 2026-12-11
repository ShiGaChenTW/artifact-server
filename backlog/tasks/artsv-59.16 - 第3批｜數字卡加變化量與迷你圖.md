---
id: ARTSV-59.16
title: 第3批｜數字卡加變化量與迷你圖
status: Done
assignee: []
created_date: '2026-12-10T23:14:41Z'
updated_date: '2026-12-11T04:51:33Z'
labels:
  - batch-3
dependencies: []
references:
  - https://21st.dev/@emiralbayrak038/components/kpi-stat-card
parent_task_id: ARTSV-59
priority: low
ordinal: 115000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#47840 KPI Stat Card。首頁、專案頁、儲存空間。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 數字卡顯示本期變化量與迷你折線（資料來自現有期間）
- [x] #2 首頁、專案頁、儲存空間改用
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Batch 3：新增 ui/stat-card（StatCard + Sparkline）。首頁／專案頁讀數卡（ReadingsCard，專案頁為同一 dashboard 帶 project scope）與儲存空間數字列改用。變化量取自本期資料（versionsInWindow、threadsOpened−Resolved、growth addedBytes），迷你折線取自 storage.growth；「全部期間」不顯示變化量。測試：tests/browser/artsv-59-batch3.spec.ts ARTSV-59.16。

verify:iteration（commit 5c0dcd4，PR #71）：exit=0，browser 181 passed (7.5m)。之後只改了 CSS（兩個橫幅的側邊色條改成整圈淡色邊框），重建後 ARV-008/UXR-032/UXR-029 6 passed。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
