---
id: ARTSV-59.1
title: 第1批｜新增 ui/kbd 快捷鍵標示
status: Done
assignee: []
created_date: '2026-12-10T23:14:20Z'
updated_date: '2026-12-11T04:51:32Z'
labels:
  - batch-1
dependencies: []
references:
  - https://21st.dev/@ai2/components/kbd-combo
parent_task_id: ARTSV-59
priority: high
ordinal: 100000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#28308 Combo Kbd。取代 review-app.tsx、review-command-palette.tsx 的 21 處手寫 <kbd>。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 新增 components/ui/kbd.tsx（單鍵與組合鍵）
- [x] #2 工具列、底部列、指令列的快捷鍵全改用 ui/kbd，原始碼不再有手寫 <kbd>
- [x] #3 月夜與黎明主題下大小、框線一致
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
commit 2718f80；33f6fce 修正窄螢幕快捷鍵沒隱藏（.as-kbd 權重蓋掉舊規則，UXR-035-B 抓到）。驗證：npx playwright test tests/browser/uxr-035-ui-consistency-cleanup.spec.ts

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
