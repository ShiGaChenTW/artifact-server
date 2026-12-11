---
id: ARTSV-59.18
title: 第3批｜資料夾樹
status: Done
assignee: []
created_date: '2026-12-10T23:14:43Z'
updated_date: '2026-12-11T04:51:33Z'
labels:
  - batch-3
dependencies: []
references:
  - https://21st.dev/@edwinvakayil/components/file-tree
parent_task_id: ARTSV-59
priority: low
ordinal: 117000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
21st：#19150 File Tree。檔案頁資料夾側欄只一層、搬移對話框平鋪。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 新增可展開資料夾樹，檔案頁側欄與搬移對話框共用
- [x] #2 鍵盤方向鍵展開／收合
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Batch 3：新增 review/folder-tree.tsx（FolderTree / LoadedFolderTree / folderTreeKeys），檔案頁側欄與搬移對話框共用；子資料夾展開時才讀取。方向鍵：上下移動、右展開或進入、左收合或回上層、Home/End。CSS 類別改為 .as-folder-tree__*。搬移對話框的輸入框順手改用標準 Input。測試：artsv-59-batch3 ARTSV-59.18；files/folders/e2e-reader-journeys 的按鈕名稱改 exact。

verify:iteration（commit 5c0dcd4，PR #71）：exit=0，browser 181 passed (7.5m)。之後只改了 CSS（兩個橫幅的側邊色條改成整圈淡色邊框），重建後 ARV-008/UXR-032/UXR-029 6 passed。

PR #69 合併進 main（含 #70、#71；併入 main 後衝突修正 1da581a，verify:iteration exit=0、browser 197 passed）。
<!-- SECTION:NOTES:END -->
