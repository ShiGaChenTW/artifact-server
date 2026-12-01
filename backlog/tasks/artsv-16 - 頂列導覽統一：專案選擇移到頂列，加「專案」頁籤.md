---
id: ARTSV-16
title: 頂列導覽統一：專案選擇移到頂列，加「專案」頁籤
status: In Progress
assignee: []
created_date: '2026-12-01T08:47:01Z'
updated_date: '2026-12-01T09:49:21Z'
labels:
  - navigation
dependencies: []
references:
  - project/prototypes/artifact-server-ui-flow.fig
priority: high
type: enhancement
ordinal: 54000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-01 原型評論 1、6 與後續。頂列順序：專案選擇▾、首頁、檔案、審閱、專案；所有頁面一致。頁內不再有專案選擇（首頁、檔案頁的專案下拉拿掉）。原型：第 1–14 張頂列。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 所有頁面頂列順序一致：專案選擇、首頁、檔案、審閱、專案
- [x] #2 首頁與檔案頁沒有頁內專案下拉，內容跟著頂列選的專案
- [x] #3 規格與瀏覽器測試更新，verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
頂列改成：標誌、分隔線、專案選擇▾、首頁（/review/dashboard）、檔案（/review/files，有檔案總覽才出現）、審閱、專案；設定留在右邊。首頁、檔案、垃圾桶、連結資料夾的頁內專案下拉拿掉，改由頂列 TopBarProjectSelect；首頁／檔案／垃圾桶有「所有專案」，連結資料夾與設定只列使用中專案。審閱沿用 ReviewProjectPicker，目錄按鈕移到頁籤後。「專案」暫連 /review/settings/projects（ADM-002），在該頁標為目前頁、設定標為所在區段（aria-current=true）；其他設定頁照舊標設定。未知專案的深連結保留在選單（顯示為找不到的專案），可改選所有專案恢復。規格：review-refinements-spec.md 第 6 節、ledger 新增 UXR-022，UXR-019 改寫。測試：tests/browser/uxr-022-top-nav.spec.ts；home/files/trash spec 改點「檔案」。注意：本任務檔原只在 feat/artsv-15-dark-frame，已複製到本分支以便更新。

pnpm verify:iteration 於 2026-12-01 結束碼 0（瀏覽器 107 項全過）；UXR-022 附 browser.json 證據標為 verified。
<!-- SECTION:NOTES:END -->
