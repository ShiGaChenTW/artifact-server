---
id: ARTSV-52
title: 審閱白板 critique 第八輪修正
status: Done
assignee: []
created_date: '2026-12-06T15:39:38Z'
updated_date: '2026-12-06T17:36:35Z'
labels: []
dependencies: []
priority: high
ordinal: 101000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
第 8 輪 impeccable critique（28/40，snapshot .impeccable/critique/2026-12-06T15-33-26Z）。Scott 選：全部含小地方；通知固定在留言欄底部；送出通知的復原先查狀態，已被領取就確認。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 送出通知的「復原」先確認派工狀態；任一筆已被領取時，跳出與卡片相同的確認框（保留派工／撤回 N 則留言），確認後顯示「重新派工」通知；全部排隊中時直接撤回。復原後文字改用派工／回到未解決的用語（中英）
- [x] #2 Agent 離線且所有卡片屬於同一個派工時，取消派工只在離線橫幅出現一次；橫幅為兩個動作：連接 Agent（主）、取消派工（次）。多個派工時維持每卡取消
- [x] #3 派工通知固定在留言欄底部、與留言欄同寬，不覆蓋文件；留言欄收起時退回畫面下方。通知可用關閉鈕與 Esc 關閉；連續取消時不得讓前一則仍可復原的通知無聲消失（佇列或合併，PR 說明做法）
- [x] #4 處理中標籤改為中性底＋淡線（rule 階），只有文字全墨；目前位置（寬版目錄、窄版清單、選單）統一一種畫法：選中底色＋600＋Ocean 標記，符合 DESIGN.md Two Blues
- [x] #5 滑鼠取消後焦點落在清單，不讓單張卡片因 :focus-within 冒出送出鈕；鍵盤取消維持落在卡片
- [x] #6 小地方：寬版頁尾句子不折行或改短；全部標為已解決不能按時不顯示說明行（狀態已由標題列與狀態卡表達）；取消流程動詞統一；窄版 700px 不提供大於視窗的原始寬度或標明；卡片離線時標籤與標題列一致
- [x] #7 新增規格 §32、ledger UXR-048，UXR-048-B/F 瀏覽器測試（真 dispatch API，無 mock）；DESIGN.md、GLOSSARY 同步；pnpm verify:iteration 在最終 HEAD exit 0
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #63 merged (head c1c5d01, 9/9 checks green). UXR-048 §32. 通知貼在頁尾列上方；連續取消同 Agent 合併、不同 Agent 排隊；狀態篩選列未改（屬篩選非所在位置）。
<!-- SECTION:NOTES:END -->
