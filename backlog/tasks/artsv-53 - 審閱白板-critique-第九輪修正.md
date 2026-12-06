---
id: ARTSV-53
title: 審閱白板 critique 第九輪修正
status: Done
assignee: []
created_date: '2026-12-06T17:48:32Z'
updated_date: '2026-12-06T20:15:21Z'
labels: []
dependencies: []
priority: high
ordinal: 102000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
第 9 輪 impeccable critique（30/40，snapshot .impeccable/critique/2026-12-06T17-43-43Z）。Scott 選：全部含小地方；通知改成留言欄裡的一列；截圖繁中為主、英文補寬窄各一張。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 派工通知在留言欄開著時是留言欄裡的一列（列表與頁尾之間，在 DOM 與 Tab 順序中緊接列表），不再 portal 到 body、不覆蓋列表最後一張卡、不用每幀量位置；留言欄收起時退回畫面下方浮動。新增「跳到通知」快捷鍵並列入快捷鍵說明；Esc 在通知可見時有合理行為
- [ ] #2 送出通知的復原遇到部分成功時，如實寫出 N 則回到未解決、M 則已送達或失敗，並對成功撤回的部分提供重新派工；不再只說太晚了
- [ ] #3 排隊中的通知有可見標示（例如 +1）；hover／focus 不會讓其他 Agent 的通知無限期被擋
- [ ] #4 全部標為已解決不能按時，頁尾句子不被擠成細欄（整行顯示、按鈕換行或拿掉（0）），寬版 360px 留言欄最多兩行
- [ ] #5 英文用詞統一：dispatch／comment，取代 thread、send、annotations 在派工流程中的混用；狀態名稱開頭大寫；GLOSSARY 同步
- [ ] #6 小地方：DESIGN.md 頁尾原因句的矛盾與 review-board-comments.css 舊註解修正；繁中撤回通知寫出 Agent 名稱；滑鼠取消後不讓游標下的卡片因 hover 冒出送出鈕（或說明為何保留）
- [ ] #7 新增規格 §33、ledger UXR-049，UXR-049-B/F 瀏覽器測試（真 dispatch API，無 mock）；DESIGN.md、GLOSSARY 同步；pnpm verify:iteration 在最終 HEAD exit 0；截圖繁中為主、英文寬窄各一張
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #64 merged. verify:iteration exit 0 on d2d4ffb; CI 9/9 green on 4d5c2d1. Also stabilized flaky UXR-035-F (waits for board cards before measuring; pre-existing, failed 2/6 on main). Known pre-existing flake: DRF-001.
<!-- SECTION:NOTES:END -->
