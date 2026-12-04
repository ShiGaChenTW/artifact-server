---
id: ARTSV-47
title: 審閱白板 critique 第五輪修正
status: Done
assignee: []
created_date: '2026-12-04T15:01:34Z'
updated_date: '2026-12-04T16:03:28Z'
labels: []
dependencies: []
priority: high
ordinal: 96000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
來源：.impeccable/critique/2026-12-04T15-00-43Z__apps-web-src-review-review-board-tsx.md（28/40）。Scott 決定：五個問題全修（含 P3）；等待鈕拿掉數字。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 ≤760px 狀態列每組標籤與數字緊靠（不再 space-between），組與組之間用較大間距或細分隔線，700×900 時每個數字到自己標籤的距離小於到下一個標籤的距離
- [x] #2 派工後標題列等待控制不帶數字，改為依最遠進度顯示「排隊中 · 等待 Agent ▸」或「Agent 處理中 ▸」（英文對應），數字只留在狀態卡；全部標為已解決（N）的數字保留並在 §24 寫明這是動作數量例外
- [x] #3 只要有被派工持有的留言，等待控制就顯示，不論 Agent 是否連線；Agent 離線時加次要文字或 title 提示連接；已派工卡片在任何檢視都顯示相同的派工操作（取消派工），且不提供單張標為已解決（與全部標為已解決規則一致），若資料模型需要則說明
- [x] #4 ≤760px 大綱卡改為可展開的「目前章節 ▾ n/N」，展開列出所有章節可跳轉，鍵盤可操作；既有大綱導覽與鍵盤捲動測試（UXR-023、UXR-030）仍通過
- [x] #5 全部標為已解決數量為 0 時，底列左側文字寫出原因（不只 title）；狀態列說明在鍵盤聚焦時也可得（不只 hover）
- [x] #6 規格新增一節，ledger 用 UXR-045，UXR-045-B / UXR-045-F 瀏覽器測試涵蓋以上；DESIGN.md 同步
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #60 合併（UXR-045，verify:iteration exit 0，CI 6 過；macOS portability 0 步取消＝無 runner，依慣例不擋）。與卡片不同：Agent 主動斷線時伺服器釋放派工，顯示連接 Agent，離線仍持有只在心跳逾時 90 秒時出現；取消派工撤回整次派工。待觀察：無可送時底列疊兩句話略冗長。
<!-- SECTION:NOTES:END -->
