---
id: ARTSV-12
title: 首頁：儀表板與檔案合併成一頁
status: Done
assignee: []
created_date: '2026-11-30T16:01:43Z'
updated_date: '2026-11-30T20:37:33Z'
labels:
  - ui-redesign
dependencies: []
priority: high
type: enhancement
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-01：儀表板和檔案列表合併成同一頁，頁名「首頁」。示意圖：~/Documents/-Inbox/2026-11-30_proposal_ui-ux-redesign/merge-home.png。
- 頂端導覽從「審閱／儀表板／檔案」改成「審閱／首頁」。
- 首頁分頁：檔案、活動、概況、儲存空間、連結資料夾（有此功能時）、垃圾桶。每個分頁保留自己可重新整理的網址；舊網址照常可用。
- 專案與時間範圍放在分頁列右邊，所有分頁共用；檔案篩選列裡的「所有專案」拿掉。
- 數字列每個分頁都顯示（Scott 2026-12-01）：待你確認、新版本、失敗的派工｜Artifact、未解決留言串、派工、已儲存。
- 儀表板的「最近 Artifact」和檔案列表重複，拿掉。
- 只動版面結構，配色與元件樣式沿用閱讀器。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 頂端導覽只有審閱與首頁，首頁指向檔案分頁
- [x] #2 六個分頁都有同一個頁首、專案與時間範圍、數字列
- [x] #3 舊的 /review/dashboard、/review/files、/review/files/trash、/review/linked-folders 網址照常開啟對應分頁
- [x] #4 既有儀表板、檔案、垃圾桶、連結資料夾行為測試更新後通過，verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-01 實作完成，等 Scott 看畫面。verify:iteration exit 0；瀏覽器 104/104；新增 UXR-019（tests/browser/home.spec.ts）。與示意圖差異：「需要你處理」三格點開是項目清單，不是篩選檔案列表（檔案 API 不能依這三種狀態篩選）。

2026-12-01 PR #10 合併（1bd9483），正式版已更新。
<!-- SECTION:NOTES:END -->
