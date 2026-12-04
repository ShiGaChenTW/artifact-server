---
id: ARTSV-43
title: '審閱白板 critique 修正（PR #55 後，24/40）'
status: Done
assignee: []
created_date: '2026-12-04T06:44:15Z'
updated_date: '2026-12-04T07:47:43Z'
labels:
  - ui-redesign
dependencies:
  - ARTSV-11.6
priority: high
ordinal: 92000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
2026-12-04 impeccable critique（.impeccable/critique/2026-12-04T06-36-30Z__apps-web-src-review-review-board-tsx.md）對 PR #55 後的白板評 24/40。Scott 決定：PR #55 先合併，所有問題（P1–P3）另開本卡修；沒接 Agent 時標題列按鈕改成「連接 Agent」。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 P1：沒有已連線 Agent 時，標題列的交給 Agent 位置改成「連接 Agent」按鈕（一鍵開啟連接流程）；有 Agent 時恢復交給 Agent。留言面板底部狀態文字分三種：沒有可交給 Agent 的留言／有未解決的留言可以交給 Agent／有未解決的留言，但沒有已連線的 Agent；停用狀態都有 title 與 aria-describedby 說明原因
- [x] #2 P1：寬度 ≤760px 時留言狀態卡四個數字（未解決、待你確認、已派工、已解決）不需捲動就看得到；脈絡展開或狀態卡不可見時，留言按鈕恢復顯示未解決數
- [x] #3 P2：比較移出模式切換，放到版本標籤旁；只有一個版本時隱藏；模式切換只剩閱讀／標註，aria-pressed 只反映模式
- [x] #4 P2：標題列目錄旁加 ‹ n/N › 換 artifact，tooltip 標出 ← → / K J
- [x] #5 P3：置中／自由視角改成分段控制；寬度選單文字改為「原始寬度 780px」（不用中點）；拿掉 Agent 狀態裝飾圓點；留言卡內動作按鈕對齊一致；留言卡作者不顯示英文 Local（改用繁中或實際名稱）
- [x] #6 全部標為已解決：有確認或可復原；部分失敗時告知哪些沒成功
- [x] #7 規格與 ledger 更新（新 UXR 編號），有 B/F 瀏覽器測試；pnpm verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-04：PR #56 合併（60fe888，UXR-041）。差異：英文寬度選單用 Narrow/Original/Wide 560/780/1040px（UXR-035-B 390px 換行限制）；Local 只在前端顯示為「本機」（伺服器 src/local 寫死）；全部標為已解決改成每筆都試＋8 秒復原；‹ n/N › 與標題列比較只在標註模式。macOS portability 合併時仍在排隊。
<!-- SECTION:NOTES:END -->
