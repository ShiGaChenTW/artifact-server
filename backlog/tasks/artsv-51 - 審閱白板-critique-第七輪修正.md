---
id: ARTSV-51
title: 審閱白板 critique 第七輪修正
status: Done
assignee: []
created_date: '2026-12-06T09:31:29Z'
updated_date: '2026-12-06T13:03:49Z'
labels: []
dependencies: []
priority: high
ordinal: 100000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
第七輪 /impeccable critique（28/40，snapshot .impeccable/critique/2026-12-06T08-59-00Z）。Scott 選：全部含小地方；已領取的取消保留確認，通知按鈕改『重新派工』並說明會重新排隊，排隊中的取消不問、給真正的『復原』。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 白板卡片忽略已取消的派工：顯示留言本身狀態（未解決），不出現紅色『已取消』；可選擇在資訊列放中性的『已取消派工』
- [x] #2 已領取的取消：先確認，成功通知寫明已取消並附『重新派工』（說明會重新排隊）；排隊中的取消：不確認，通知附『復原』。確認框按鈕改成『保留派工』／『撤回 N 則留言』（單則時『撤回留言』）
- [x] #3 已領取但 Agent 離線時，等待控制顯示『處理中 · Agent 離線』（警示色）；已派工檢視的離線說明同時在這個情況出現，附連接 Agent 與取消派工
- [x] #4 窄版：章節鈕顯示目前章節名稱加 n/N；看板控制列四顆下拉用同一個尾端箭頭；目錄清單的目前章節用勾或選中底色標示
- [x] #5 通知：滑鼠移上或聚焦時暫停計時，重送進行中不消失；確認取消後焦點落在合理位置（不掉到 body）
- [x] #6 小地方：同一流程統一用『留言』；『復原中…』用語一致、句尾標點一致；排隊中/處理中標籤可區分且不用操作藍；連接 Agent 連結不斷行；Agent 列寫『1 個 Agent 離線』；『交給 審閱 Agent』多餘空格
- [x] #7 spec §31 UXR-047、conformance、tests/browser/uxr-047 的 B/F 測試；pnpm verify:iteration 在最終 HEAD 上 exit 0
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #62 merged (head 19c4766, 9/9 checks green). UXR-047 §31. 復原/重新派工皆為新建派工（無伺服器還原）。PM 補修 e2e-review-board:257 的捲動時序測試。
<!-- SECTION:NOTES:END -->
