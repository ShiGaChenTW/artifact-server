---
id: ARTSV-44
title: '審閱白板 critique 第二輪修正（PR #56 後，26/40）'
status: Done
assignee: []
created_date: '2026-12-04T08:22:51Z'
updated_date: '2026-12-04T09:42:14Z'
labels:
  - ui-redesign
dependencies:
  - ARTSV-43
priority: high
ordinal: 93000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
2026-12-04 第二次 impeccable critique（.impeccable/critique/2026-12-04T07-50-48Z__apps-web-src-review-review-board-tsx.md）評 26/40。Scott 決定修 2 個 P1 加 3 個 P2，並把留言狀態卡改成篩選、拿掉右側篩選分頁。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 P1：標註模式留言欄的卡片不再被拉長填滿欄高（列表靠上排列），一則或兩則留言時卡片高度只依內容
- [x] #2 P1：白板上的「文件目錄」卡改名「文件大綱」（英文對應 Outline），標題列的目錄（artifact 清單）有 ‹ n/N › 時不再顯示數量
- [x] #3 P2：留言狀態卡的四個狀態（未解決、待你確認、已派工、已解決）是可點的篩選按鈕（aria-pressed），點了篩選右側留言；右側留言欄原本的篩選分頁拿掉；再點一次已選的狀態回到全部；狀態卡關閉或看不到時要有替代的篩選方式（例如留言欄頂端顯示目前篩選與清除）
- [x] #4 P2：壓低上方框架：縮放（−、%、+）、符合寬度、重設位置收成一個縮放選單；卡片關閉鈕改 24px 無外框；≤760px 時版本、比較、資訊收進 ⋯；寬螢幕紙張頂端比現在至少上移 32px，且仍守 24px 白板留白規則
- [x] #5 P2：寬度選單的無障礙名稱改為「文件寬度」（英文 Document width），改用專案共用的選單元件，不用原生 select 樣式
- [x] #6 規格與 ledger 更新（新 UXR 編號），DESIGN.md 同步，有 B/F 瀏覽器測試；pnpm verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-04：PR #57 合併（f24b0ac，UXR-042）。差異：寬螢幕白板控制列移到左欄第一張卡，紙張上移 48px（UXR-030/040 文字同步改）；卡片關閉鈕 24px 列為 UXR-029 例外。macOS portability 沒排到 runner（0 步驟取消）。已知未處理：留言卡底部仍保留隱藏回覆按鈕的空間（約 50px）；窄螢幕文件大綱卡只看得到第一個標題（原本就有）。
<!-- SECTION:NOTES:END -->
