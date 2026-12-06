---
id: ARTSV-50
title: 審閱白板 critique 第六輪修正
status: Done
assignee: []
created_date: '2026-12-06T07:21:28Z'
updated_date: '2026-12-06T08:55:06Z'
labels: []
dependencies: []
priority: high
ordinal: 99000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
第六輪 /impeccable critique（26/40，snapshot .impeccable/critique/2026-12-06T06-56-27Z）。Scott 選：全部含 P3；取消派工＝按鈕標數量＋成功通知可復原＋已領取先確認；卡片狀態標籤改成「處理中」。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 多則派工時卡片上的取消按鈕寫「取消派工（N 則）」；取消成功顯示通知附「復原」（重新送出同一批）；Agent 已領取時先確認並提示「Agent 可能已開始處理」；成功取消被朗讀（live region）
- [x] #2 Agent 離線時等待控制項顯示「排隊中 · Agent 離線」（警示色）；按下打開的已派工檢視有「連接 Agent」入口
- [x] #3 白板卡片上已領取／已送達的派工標籤改成「處理中」，和標題列「Agent 處理中」一致；GLOSSARY 同步
- [x] #4 ≤760px 目錄 n/N 和狀態收進看板控制列成兩個小下拉鈕，文件上方 chrome 至少省 ~60px
- [x] #5 有留言被派工佔住時，面板底部只剩一句說明，不再疊兩句
- [x] #6 spec §30 UXR-046、conformance、tests/browser/uxr-046 的 B/F 測試；pnpm verify:iteration exit 0
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #61 merged (head 61722ab, 9/9 checks green). UXR-046 §30. 窄版拿掉卡片關閉鈕（只在寬版可關）；英文按鈕 Cancel send (N)。
<!-- SECTION:NOTES:END -->
