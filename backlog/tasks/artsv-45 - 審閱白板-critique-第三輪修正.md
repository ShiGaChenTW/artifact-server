---
id: ARTSV-45
title: 審閱白板 critique 第三輪修正
status: Done
assignee: []
created_date: '2026-12-04T11:17:02Z'
updated_date: '2026-12-04T12:16:26Z'
labels: []
dependencies: []
priority: high
ordinal: 94000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
來源：.impeccable/critique/2026-12-04T11-16-09Z__apps-web-src-review-review-board-tsx.md（27/40）。Scott 決定：五個優先問題全修（含 P3）；狀態卡篩選改成互斥分類＋全部列。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 狀態卡四列互斥：未解決只算未派工且未解決的留言，派工兩則顯示 0／0／2／0（待你確認、已解決照既有模型互斥）；新增一列「全部 N」（英文 All）為預設選中；留言面板頂部在有篩選時一直顯示「篩選：X · 清除」
- [x] #2 選中的狀態列改用分段控制的選中樣式（墨色填滿），不再用左側色條（DESIGN.md 禁止 side stripe），寬與窄螢幕皆同
- [x] #3 留言卡不再有隱藏回覆框佔位：回覆框不在版面中（display:none 或不渲染），操作列有「回覆」文字鈕點了才展開，鍵盤聚焦仍可到達
- [x] #4 ≤760px：文件大綱卡不切字（最大高度＋可捲動＋邊緣淡出，或與狀態卡併為精簡列），文件上方外框高度比現在少，700×900 時紙張頂端至少上移 40px
- [x] #5 沒有已連線 Agent 時，留言面板不再重複「連接 Agent」連結（標題列那顆保留）；留言面板底列固定左文右鈕，「全部標為已解決」不換行到第二行
- [x] #6 規格新增一節，ledger 用 UXR-043，UXR-043-B / UXR-043-F 瀏覽器測試涵蓋以上；DESIGN.md 同步
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #58 合併為 c805f77（UXR-043，verify:iteration exit 0，CI 9/9 過）。已知取捨：窄螢幕大綱卡一次只見一列需捲動；狀態列選中在所有配色皆墨色填滿，與非 reader 配色的分段控制不同。
<!-- SECTION:NOTES:END -->
