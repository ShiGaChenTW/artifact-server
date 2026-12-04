---
id: ARTSV-46
title: 審閱白板 critique 第四輪修正
status: Done
assignee: []
created_date: '2026-12-04T13:45:04Z'
updated_date: '2026-12-04T14:52:46Z'
labels: []
dependencies: []
priority: high
ordinal: 95000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
來源：.impeccable/critique/2026-12-04T13-37-27Z__apps-web-src-review-review-board-tsx.md（28/40）。Scott 決定：五個問題全修（含 P3）；全部標為已解決只處理未解決；派工後主按鈕改顯示狀態。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 派工後沒有可送的留言時，標題列主按鈕不再是變暗的停用鈕，改成狀態控制「已派工 N · 等待 Agent」（英文 Dispatched N · Waiting for agent），點了把狀態卡篩選設為已派工並打開留言面板；仍有可送留言時維持「交給 <Agent>」；無 Agent 時維持「連接 Agent」；窄螢幕同樣適用
- [x] #2 全部標為已解決只處理「未解決」分類（開放且未派工、非待你確認）的留言；按鈕標示會處理的數量（例如「全部標為已解決（2）」）；數量為 0 時停用並以 title 與無障礙描述說明；復原與部分失敗回報照舊
- [x] #3 狀態卡選中列改用分段控制選中段的 token，跟著配色走；選「全部」時用安靜樣式，選其他分類時才用完整選中填色；深色主題下選中的「全部」列不能比主按鈕醒目
- [x] #4 ≤760px 大綱卡不再只顯示與標題重複的 H1：改為顯示目前所在章節，或改成「文件大綱 ▾ 目前章節」選單，可切換到其他章節
- [x] #5 用語一致：寬窄螢幕狀態列都是標籤在前、數字在後；「回覆」改成安靜按鈕樣式不像連結；已派工卡片也能回覆（若資料模型允許，否則說明）；作者為目前使用者時不重複顯示「本機」；四個狀態列有 title 說明；Agent 列「1 個已連線」改為「1 個 Agent 已連線」
- [x] #6 規格更新：§25 resolve-all 範圍與 DESIGN.md never a disabled send 一致；新增一節，ledger 用 UXR-044，UXR-044-B / UXR-044-F 瀏覽器測試涵蓋以上；DESIGN.md 同步
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #59 合併（UXR-044，verify:iteration exit 0，CI 9/9 過）。與卡片不同：窄螢幕大綱採「顯示目前章節」（隱藏重複 H1、自動捲到目前章節），選單版會破壞 6 個既有大綱導覽測試；本機 token 建立的留言仍顯示「本機」，目前使用者的顯示「你」；派工狀態鈕不帶下拉選單。
<!-- SECTION:NOTES:END -->
