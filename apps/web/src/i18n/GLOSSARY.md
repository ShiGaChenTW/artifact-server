# Artifact Server 繁中用語表

介面翻譯一律照這份；要改用詞，先改這裡再改字典（`apps/web/src/i18n/messages/`）。2026-11-24 定案。

- 用途：fork 的網頁介面加入繁體中文（預設），英文保留為第二語言。
- 範圍：`/review`、`/review/dashboard`、`/review/settings/*`，以及 Annotate 時 iframe 內的選取留言框（輸入框、儲存、移除目標、展開與關閉、段落／清單項目等目標標籤、送出快捷鍵提示，字典在 `review-frame/composer-patch.ts`）。不含給 agent 的提示詞、CLI 與 MCP 輸出。2026-12 起 iframe 內的留言框也照語言設定翻譯。
- 次數是英文字串裡出現的大約次數，只用來判斷優先順序。
- ★ 表示需要你決定；其他項目沒意見就照「建議」走。
- ✅ 表示 2026-11-24 已由 Scott 定案。

## 一、核心名詞

| 英文 | 次數 | 建議 | 替代 | 備註 |
|---|---|---|---|---|
| ✅ artifact | 231 | Artifact（不翻） | 產出物、成品 | 產品名稱是 Artifact Server，和 Claude 的 Artifact 用法一致 |
| project | 117 | 專案 | 計畫 | |
| folder / project root | | 資料夾／專案根目錄 | | |
| version | 72 | 版本 | | `v3` 這類版本號維持原樣 |
| current version | 20 | 目前版本 | 最新版本 | 還原舊版之後，「目前」不一定是「最新」 |
| comment | 131 | 留言 | 註解、評論 | |
| thread | 16 | 留言串 | 討論串 | |
| reply | 35 | 回覆 | | |
| resolve / resolved | 32 | 標為已解決／已解決 | 結案 | |
| open（留言狀態） | | 未解決 | 開啟中 | 對應 resolved |
| reopen | | 重新開啟 | | |
| tag | 28 | 標籤 | | |
| ✅ agent | 56 | Agent（不翻） | AI 代理、代理程式 | 這個領域在台灣多半直接講 Agent |
| ✅ dispatch | 22 | 派工 | 指派、送交 | 把留言打包交給 agent 處理 |
| send to agent | 19 | 交給 Agent | 傳給 Agent | 動作一律「交給 Agent」，名詞一律「派工」；選單、指令列、按鈕、提示與快捷鍵說明都用這一組，不用「傳送」「交出」「送出」（送出只留給留言與回覆本身，UXR-058） |
| bundle | 1 | 一批留言 | 批次 | |
| 派工流程裡的 annotation／thread | | 留言 | 標註、留言串 | 送出、取消、復原的通知與「附上備註傳送」一律說「留言」（UXR-047）；「標註」只當模式名稱（閱讀／標註） |
| cancel dispatch（確認框） | | 保留派工／撤回 N 則留言（單則：撤回留言） | 取消／取消派工 | 確認框兩顆按鈕不能都叫「取消」（Keep dispatch／Withdraw N comments，UXR-047） |
| send again（取消已領取的派工後） | | 重新派工 | 復原 | 已領取的派工不能還原，只能重新排隊，所以不叫「復原」（英文 Dispatch again，UXR-047、UXR-049） |
| 取消派工流程的動詞 | | 「取消」只接「派工」：取消派工、要取消這次派工嗎？、已取消派工、已取消交給…的派工；「撤回」只接「留言」：撤回 N 則留言 | 取消留言、撤回派工、單獨的「已取消」 | 卡片、確認框標題與按鈕、通知用同一組搭配；白板上不單獨寫「已取消」（Cancel dispatch／Cancel this dispatch?／Withdraw N comments／Canceled the dispatch，UXR-048、UXR-049） |
| undo a send（送出通知的復原，派工都還在排隊） | | 已取消交給 <Agent> 的派工，N 則留言回到未解決。 | 已取消派工，N 則留言回到未解決。（沒寫是哪個 Agent） | 英文 Canceled the dispatch to <agent>: N comments back in Open.；任一筆已被領取時先跳出與卡片相同的確認框（UXR-048）；要寫出 Agent 名稱（UXR-049） |
| undo a send, partly（只撤回得了一部分） | | 已取消交給 <Agent> 的部分派工：N 則留言回到未解決，M 則已送達、無法撤回。（不是因為已送達時寫「M 則沒能撤回」） | 太晚了，無法復原 | 英文 Canceled part of the dispatch to <agent>: N comments back in Open, M already delivered and could not be called back.；按鈕「重新派工」只重送撤回成功的部分（UXR-049） |
| notices waiting（排隊中的通知） | | +N；名稱「還有 N 則通知在排隊，按下顯示下一則」 | 更多通知 | 英文 N more notices waiting；按下顯示下一則（UXR-049） |
| go to the dispatch notice（快捷鍵說明） | | 跳到派工通知（N） | 前往通知 | 英文 Go to the dispatch notice（UXR-049） |
| close notice | | 關閉通知 | 關閉、隱藏 | 派工通知的關閉鈕；Esc 也能關（UXR-048） |
| mailbox | 2 | 收件匣 | | |

## 二、動作

| 英文 | 建議 | 替代 | 備註 |
|---|---|---|---|
| ✅ publish / published | 發布／已發布 | 發佈 | 教育部標準寫法是「發布」，「發佈」也很常見，全站統一用一個 |
| review（動詞與模式） | 審閱 | 檢閱、審查 | 「Back to review」翻成「返回審閱」 |
| share | 分享 | | |
| download | 下載 | | |
| delete | 刪除 | | |
| trash／move to trash | 垃圾桶／移到垃圾桶 | 資源回收筒 | 可復原的刪除 |
| recover（垃圾桶）／undo | 復原 | 救回、還原 | 「還原」保留給版本還原；進行中寫「正在復原…」，白板上的派工與全部標為已解決通知一致（UXR-047） |
| purge | 永久刪除 | 清除 | 無法復原；目前不會釋出磁碟空間 |
| move / rename | 移動／重新命名 | | |
| restore | 還原 | | |
| make current | 設為目前版本 | | |
| compare | 比較 | 對照 | |
| capture | 擷取 | 抓取 | 連結來源時擷取一個版本 |
| link／relink（來源） | 連結／重新連結 | | |
| archive／unarchive（專案、檔案、資料夾） | 歸檔／解除歸檔 | 封存 | 2026-12-03 PM 定案統一用「歸檔」（ARTSV-18.5） |
| revoke | 撤銷 | 註銷 | API 金鑰 |
| rotate | 輪替 | 更換 | API 金鑰 |
| sign in／sign out | 登入／登出 | | |
| refresh／reload | 重新載入畫面（這個 Artifact 的留言與版本）／更新清單（目錄） | 重新整理、重新載入 Artifact | 兩個動詞依範圍命名（2026-12 設計評審第 3 輪 Q33） |
| copy | 複製 | | |

## 三、介面區塊與模式

| 英文 | 建議 | 替代 |
|---|---|---|
| catalog | 目錄 | 清單、列表 |
| inspector | 資訊面板 | 檢視器 |
| inspector 標題與分頁（2026-12-13） | 標題列按鈕與面板標題都叫「檔案資訊」（I）；分頁 簡介／版本（V）／屬性／檔案／活動；簡介裡的欄位叫「摘要」「詳述」 | 說明（在 zh-TW 讀成「求助」）、資訊與版本、詳細資料、詳細說明（UXR-058，第 3 輪 Q11） |
| 標題列的 ⋯（文件動作） | 文件更多動作 | 更多動作（和頂列的「網站選單」同名，第 3 輪 Q20） |
| details | 詳細資料 | 細節 |
| files (the area holding all files, trash and linked folders, ARTSV-17) | 檔案 | |
| all (the Files tab listing every live file) | 全部 | 所有檔案 |
| preview | 預覽 | |
| full screen | 全螢幕 | |
| raw artifact | 原始檔 | 原始內容 |
| focus mode | 專注模式 | |
| Reading／Annotate（Review 的唯一模式切換，ARTSV-20） | 閱讀／標註 | 不再用「互動模式」「審閱白板」；按鈕上只寫兩個字，不加「模式」 |
| board view（標註時的白板版面） | 白板檢視 | 審閱白板 |
| keyboard shortcuts | 鍵盤快捷鍵 | |
| switch Reading and Annotate（快捷鍵） | | 切換閱讀與標註（A） | Esc 切換 | Esc 只負責關閉目前這一層與離開全螢幕，不再切換模式 |
| next artifact that needs you（快捷鍵） | | 跳到下一個需要你處理的 Artifact（U） | 下一個未讀、下一個待審閱 | 目錄篩選器、Home 與專案頁的總數都叫「需要你處理」（2026-12 設計評審第 3 輪 Q12），專案頁的總數連到 Home 的清單；目錄列仍用「新版本」文字標示。「待審閱」只留作專案的狀態詞（PST-004-B） |
| needs you vs. open（用語分工） | | 合計才叫「需要你處理」（Needs you）：未解決留言＋未讀版本＋失敗派工的聯集，只用在 Home 清單標題與專案頁總數。單一留言串的狀態一律叫「未解決」（Open）；專案的狀態詞是「有未解決留言」（Open threads） | 需處理、待處理、需要注意、Needs attention | 2026-12 設計評審第 4 輪 S7；審閱頁目錄的徽章另行改名 |
| thread place（Home 留言串列的第二行） | | 第 N 處 · 章節 · 日期（Passage N · heading · date）；整頁留言寫「整份文件」（Whole version）。引文分「留言內容」與「被留言的段落」 | | 2026-12 設計評審第 4 輪 S8；N 是同一版本留言由上到下的順序 |
| add a page comment | | 新增整頁留言 | 新增留言（單獨） | Annotate 右側欄的整頁留言入口，按下才展開輸入框 |
| danger zone | 危險操作 | 危險區域 |
| settings | 設定 | |
| home (the area holding the activity, overview and storage tabs; files moved to the Files area in ARTSV-17) | 首頁 | 主頁 |
| files in <project> (the Overview list of a project's latest files) | <專案> 的檔案 | |
| dashboard | 儀表板 | 總覽 |
| activity | 活動 | 動態 |
| workspace | 工作區 | |
| draft | 草稿 | |

## 四、存取與權限

| 英文 | 建議 | 替代 | 備註 |
|---|---|---|---|
| access | 存取權限 | | |
| account required | 需要帳號 | 僅限成員 | |
| public link | 公開連結 | | |
| member／administrator／owner | 成員／管理員／擁有者 | | |
| ★ installation | 這台伺服器（暫定） | 安裝實例、站台 | 依上下文翻，例如「這台伺服器只有一個封閉的成員群組」 |
| API key | API 金鑰 | | |
| capability | 權限 | 能力 | 例如 `artifact:read` 這類代碼維持原樣 |
| token（API key、bearer credential） | 金鑰 | 權杖、Token | 介面一律寫「金鑰」或「API 金鑰」，不寫「權杖」（2026-12 設計評審第 4 輪 S11）；英文介面仍可寫 token |
| scope | 範圍 | | |
| MCP／WebMCP | 不翻 | | |

## 五、狀態

| 英文 | 建議 |
|---|---|
| queued／claimed／delivered／addressed／failed／canceled（派工） | 排隊中／已領取／已送達／已處理／失敗／已取消 |
| 派工狀態的字彙 | 排隊中 → 處理中 → 已處理，審閱頁（標題列、白板與閱讀的留言卡片、留言面板）一律這三個詞；claimed 與 delivered 都叫「處理中」，不再出現「已領取」「已送達」「Agent 處理中」（UXR-058） |
| claimed／delivered（審閱白板的留言卡片） | 處理中（Working），和標題列「Agent 處理中」一致；2026-12-13 起審閱頁的其他位置也用這個詞（UXR-046、UXR-058） |
| Agent offline（白板等待控制） | 排隊中，Agent 離線（UXR-046）；已領取後才離線時是「處理中，Agent 離線」（Working · Agent offline，UXR-047） |
| queued／working（審閱白板的留言卡片標籤） | 排隊中／處理中，兩種樣式要分得出來，都不用操作藍（UXR-047）；處理中是中性底加 rule 階淡線（UXR-048） |
| working, agent offline（審閱白板的留言卡片標籤） | 處理中，離線（Working · Offline），和標題列「處理中，Agent 離線」一致（UXR-048） |
| open comments, no agent（白板頁尾） | 未解決的留言等 Agent 連線（No agent connected），在 360px 留言欄不折行（UXR-048） |
| wider than the window（窄版文件寬度選單） | 大於視窗，以 Npx 顯示（Wider than the window: shown at Npx，UXR-048） |
| canceled dispatch（審閱白板的留言卡片） | 卡片照留言本身的狀態（未解決），不顯示紅色「已取消」；資訊列用中性色寫「已取消派工」（Dispatch canceled，UXR-047） |
| agents offline（沒有已連線、只有離線） | 1 個 Agent 離線（1 agent offline），不寫「0 個 Agent 已連線 · 1 個離線」（UXR-047） |
| idle／working／replying／disconnected（Agent 狀態） | 閒置／工作中／回覆中／已中斷連線 |
| in sync／modified／missing／unreadable（連結來源） | 已同步／已修改／找不到／無法讀取 |
| active／archived（專案） | 使用中／已歸檔 |
| active／revoked（金鑰） | 有效／已撤銷 |
| private／public link（存取） | 不公開／公開連結 |

## 六、Dashboard 與儲存空間

| 英文 | 建議 | 替代 |
|---|---|---|
| storage／stored | 儲存空間／已儲存 | |
| across every version | 所有版本合計 | |
| saved by deduplication | 去重省下 | 重複資料節省 |
| git history／mirror | Git 歷史／鏡像 | |
| budget | 額度 | 預算 |
| 7 days／30 days／90 days／all time | 7 天／30 天／90 天／全部 | |
| readings | 讀數 | 指標 |
| unread versions（Home 的需要你處理、專案頁） | 未讀版本 | 新版本（沒開過的 Artifact 不算「新」，算「未讀」；數字取自伺服器的檢視紀錄，Home 與專案頁同一個來源） |
| held by an agent（派工中、Agent 手上的留言串） | 等 Agent | 不算進「需要你處理」的筆數，另列一組 |
| first version／updated to vN（未讀版本的列） | 首個版本／更新到 vN | |
| dispatch state: claimed（Home 的派工列） | 處理中 | 已領取（派工的字彙：排隊中 → 處理中 → 已處理） |
| color palette（上方列的配色選單） | 配色 | 和亮色／暗色切換是兩件事，上方列會寫出「配色」兩個字 |
| Project settings（設定的第一個頁籤） | 專案設定 | 專案（和上方列的「專案」同名） |
| you（登入的擁有者在活動紀錄裡） | 你 | 本機管理員；API 金鑰仍用它自己的名字 |

## 七、連結的資料夾（2026-11-24 加入）

| 英文 | 建議 | 備註 |
|---|---|---|
| linked folder | 連結的資料夾 | 動作是「連結資料夾」 |
| unlink | 取消連結 | 不會動到磁碟上的檔案 |
| inventory / files | 檔案（清單） | 介面只說「檔案」 |
| pending | 待擷取 | 新檔案或已修改的已擷取檔案 |
| untracked / tracked / skipped | 新檔案／已擷取／已略過 | |
| scan / scan now | 掃描／立即掃描 | |
| pause / resume | 暫停／繼續 | |
| over limit / unavailable | 超過上限／無法使用 | 連結狀態 |
| ignore rules | 忽略規則 | `.artifactignore` 維持原樣 |
| relink suggestion | 重新連結建議 | 介面標題用「搬移過的檔案」 |

## 八、寫作規則

1. ✅ 稱呼：全站用「你」。
2. ✅ 中文和英文、數字之間加半形空格（例如「3 個版本」「Artifact 名稱」）。
3. 標點用全形：，。：；「」（）。英文代碼、檔名、指令照原樣放在 `code` 裡。
4. 按鈕用動詞，2 到 4 個字，例如「發布」「交給 Agent」「標為已解決」，不加「請」。
5. 錯誤訊息的寫法：先說發生什麼事，能說明原因就說，最後說怎麼處理；不用「哎呀」，不用驚嘆號。
6. 數字、單位、日期：數字和單位之間有空格（`213.0 kB`）；日期和相對時間跟著介面語言格式化（例如「3 小時前」）。
7. 規格逐字鎖定的英文文案（例如 SND-002）：英文模式照原文；繁中模式另訂譯文，並補一個繁中測試。

## 名稱插進句子（UXR-047）

- Agent 名稱等外來名稱插進繁中句子時，漢字和英文字母、數字之間留一個空格，漢字和漢字之間不留：「交給 Sixth reviewer」「交給審閱 Agent」。用 `apps/web/src/i18n/cjk-spacing.ts` 的 `joinZh`，不要在字串樣板裡手寫空格。英文照常。

## 派工流程的英文用詞（UXR-049）

繁中不變。英文版派工流程只用 dispatch 與 comment 兩個詞：

| 位置 | 英文 | 不再用 |
|---|---|---|
| 開始派工的按鈕（規格鎖定） | Send to <agent>、Send with a note…、Send N comments | Send N annotations |
| 派工成功 | Dispatched N comments to <agent>. | Sent N threads to … |
| 重新派工 | Dispatch again／Dispatched N comments to <agent> again. | Send again／Sent … again |
| 取消派工 | Cancel dispatch、Cancel dispatch (N) | Cancel send |
| 撤回通知 | Canceled the dispatch to <agent>: N comments back in Open. | Canceled the dispatch: …（沒寫 Agent） |
| 全部標為已解決 | Resolve all open comments (N)、Resolved N comments.、Reopened N comments. | Resolve all open threads、threads |
| 頁尾 | No comments to dispatch to an agent、Open comments are ready to dispatch to an agent | … to send to an agent |
| 狀態名稱 | 開頭大寫：Open、Resolved | open、resolved |

「thread」留在非派工的頁面（例如專案頁的 Open threads），那些字串不動。

