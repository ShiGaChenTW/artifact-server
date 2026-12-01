---
id: ARTSV-17
title: 首頁：列出專案檔案，拿掉專案統計表，分頁調整
status: In Progress
assignee: []
created_date: '2026-12-01T08:47:02Z'
updated_date: '2026-12-01T11:55:40Z'
labels:
  - home
dependencies:
  - ARTSV-16
references:
  - project/prototypes/artifact-server-ui-flow.fig
priority: medium
type: enhancement
ordinal: 55000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-01 原型評論 6 與後續。首頁分頁：活動／概況／儲存空間；垃圾桶移到檔案頁（全部／垃圾桶）。概況底部改成「<專案> 的檔案」清單（最近更新 5 筆＋查看全部）。拿掉中間的「專案」統計表（改由專案頁提供）。原型：第 1、10 張。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 首頁概況下方顯示頂列所選專案的最近檔案，點檔名進入審閱
- [x] #2 首頁沒有專案統計表；垃圾桶在檔案頁
- [x] #3 瀏覽器測試更新，verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
實作（未 commit）：
- 首頁分頁只剩 活動／概況／儲存空間；檔案區自己一列：全部（含數量）／垃圾桶／連結的資料夾（有開這功能才出現）。共用 HomeHead，依目前分頁決定標題與分頁列。
- 連結的資料夾放在檔案分頁第三格：它管理檔案來源，頂列本來就標「檔案」。沒有 file overview 的安裝沒有「檔案」區，垃圾桶與連結的資料夾改附在首頁分頁列，頂列標「首頁」。
- 概況底部新增「<專案> 的檔案」：最近更新 5 筆（名稱、版本、類型、標籤、留言數、大小、更新時間），點名稱進審閱，「查看全部 N 個檔案 →」開該專案的檔案頁。資料用既有 /api/v1/files（limit 5、updated desc）與 /api/v1/files/facets 的 total，沒有新增 endpoint。
- 所有專案時顯示「所有專案的檔案」，跨專案最近 5 筆並多一欄專案，連到不篩選的檔案頁。
- 拿掉專案統計表（dashboard-projects.tsx 與其 CSS、i18n）；概況原本的「最近更新」表也拿掉，避免與新清單重複。DSH-008 明文承諾這張表，改回 specified、移除 evidence，行為改寫成專案頁（ARTSV-18）。
- 舊網址照舊；頂列在全部／垃圾桶／連結的資料夾標檔案，在活動／概況／儲存空間標首頁。
- Ledger：新增 UXR-024（B/F）與 review-refinements-spec §7；UXR-019、UXR-022 文字更新。測試：新增 uxr-024-home-files.spec.ts，更新 home、files、trash、linked-folders、uxr-022 spec；刪除 dsh-project-overview.spec.ts。

驗證：pnpm verify:iteration exit 0（browser.json 106 passed、0 failed，2026-12-01T11:43:18Z）；UXR-024 改 verified 並附 evidence，UXR-019／UXR-022 evidence 時間更新；conformance:validate 通過。
<!-- SECTION:NOTES:END -->
