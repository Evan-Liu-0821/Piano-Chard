# 開發規範（Development Guide）

日期：2026-12-23｜規格目標：V1.0.0｜狀態：V1.0.0 已正式發布

## 1. 技術架構

採 React + TypeScript + Vite 的前端靜態網站，使用 SVG 或可等效呈現真實黑白鍵的 HTML/CSS 組件、Web Audio API、LocalStorage、Service Worker、Web App Manifest。初版無伺服器及登入。V0.1.0 採 React 19.2.3、TypeScript 5.9.3、Vite 7.3.1 與 pnpm 11.25.0，依賴版本鎖定於 pnpm-lock.yaml。V0.2.0 沿用既有核心套件，新增 Playwright 1.62.1 執行 WebKit 介面測試。

## 2. 預計目錄

```text
.
├── README.md
├── PRODUCTSPEC.md
├── ROADMAP.md
├── DEVELOPMENT.md
├── CHANGELOG.md
├── package.json
├── public/
│   ├── manifest.webmanifest
│   └── icons/
├── src/
│   ├── app/
│   ├── domain/
│   │   ├── notes.ts
│   │   ├── chordDefinitions.ts
│   │   ├── chordParser.ts
│   │   ├── chordEngine.ts
│   │   ├── pianoKeys.ts
│   │   ├── practiceSettings.ts
│   │   ├── practiceRecords.ts
│   │   ├── quizGenerator.ts
│   │   ├── answerEvaluator.ts
│   │   └── practiceSession.ts
│   ├── components/
│   │   ├── PianoKeyboard.tsx
│   │   └── ChordDetails.tsx
│   ├── features/
│   │   ├── lookup/
│   │   ├── practice/
│   │   └── statistics/
│   ├── services/
│   │   ├── audio.ts
│   │   └── storage.ts
│   └── styles/
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

## 3. 核心資料模型

```ts
type ChordType =
  | 'major' | 'minor' | 'augmented' | 'diminished'
  | 'major7' | 'minor7' | 'dominant7' | 'halfDiminished7';

interface ChordDefinition {
  id: ChordType;
  suffix: string;
  nameZh: string;
  degrees: readonly string[];
  semitones: readonly number[];
  aliases: readonly string[];
}

interface ChordRef {
  rootPitchClass: number; // 0–11
  rootSpelling: string;   // e.g. C#, Db
  type: ChordType;
}

interface Question {
  id: string;
  mode: 'A' | 'B';
  chord: ChordRef;
  midiNotes: number[];
}

interface Attempt {
  id: string;
  sessionId: string;
  questionId: string;
  mode: 'A' | 'B';
  rootPitchClass: number;
  type: ChordType;
  correct: boolean;
  answeredAt: string; // ISO 8601
  elapsedMs: number;
}
```

根音音級與拼寫必須分開保存。題庫識別使用 rootPitchClass + type；使用者顯示使用 rootSpelling，避免將等音重複計入 96 組題庫。

和弦引擎的八種定義以 PRODUCTSPEC 表格為唯一基準；程式實作時集中於 chordDefinitions.ts，不在各畫面重複硬編碼。

## 4. 和弦演算法

- 音級採 C=0, C♯/D♭=1, …, B=11。
- 計算音級：`(rootPitchClass + semitone) % 12`。
- 原位 MIDI：`60 + rootPitchClass + semitone`（MIDI 60 = C4），音域 60–83（C4–B5）。
- 音名字母按 1、3、5、7 固定取根音字母向後 0、2、4、6 個自然音字母（循環 C D E F G A B），再找使其音級等於目標的升降記號；以根音位置及度數計算預期絕對音高，不能只查一張固定音級名稱表。
- 例如 D♭maj7 = D♭ F A♭ C；C♯aug = C♯ E♯ G𝄪；Cdim = C E♭ G♭；Cm7b5 = C E♭ G♭ B♭；F♯dim = F♯ A C。
- 所有八種和弦以相同引擎產生，避免組成音、公式與鍵位各自計算而不同步。

## 5. 名稱解析與等音

1. 去除外圍及允許的內部空白，正規化 Unicode ♯/♭（顯示時還原）、重升重降符號。
2. 根音字母 A–G 可接受小寫，根音的升降記號限定支援範圍（V1.0 接受單升／單降與自然音；進階重升重降根音不接受，但組成音可顯示）。
3. 完整匹配根音後的和弦後綴；使用 PRODUCTSPEC 的別名白名單。別名匹配須保留 M/m 大小寫語義：CM7 ≠ Cm7、CM ≠ Cm。禁止整個字串直接轉為小寫。
4. 返回標準類型及根音音級，保留根音輸入拼寫。G♯m7、A♭m7 可在練習 B 判定等價。
5. `Cdim7`、`Cmaj9`、`C/E` 不在 V1.0，回傳未支援（不視為 Cdim 或 Cmaj7）；未知文字回傳格式錯誤。

## 5.1 V0.2.0 查詢與共用鍵盤

- 查詢頁位於 `src/features/lookup/LookupPage.tsx`，文字輸入及根音／類型選單共用既有解析器；合法輸入立即同步選單，無效或清空輸入時清除查詢結果及和弦鍵位。
- `ChordDetails` 與 `PianoKeyboard` 都使用同一次和弦引擎結果，組成音依理論拼寫顯示，琴鍵則依實際 MIDI 音高定位。
- `pianoKeys.ts` 產生 C4–B5 共 24 鍵，白鍵等寬，黑鍵依自然音邊界位置覆蓋，符合兩黑／三黑排列。
- `PianoKeyboard` 使用原生 HTML button 及 CSS，接收標示、已選 MIDI 音及音名可見性參數。回呼 `onToggleKey` 由呼叫端控制選音；查詢頁的和弦標示與自由選音彼此獨立，便於後續練習使用同一元件。
- 鍵位具有可讀音名與八度、焦點樣式、根音及和弦音的文字標記，以及自選狀態。窄螢幕採局部橫向捲動，查詢切換至不可見的首個和弦音時會調整鍵盤捲動位置。

## 6. 練習生成與判定

- V0.3.0 以固定 96 組題庫隨機出題，排除前一題的根音／類型組合。V0.4.0 已擴充為設定 → 在所選根音 × 類型生成去重題庫 → Fisher–Yates 洗牌 → 逐題消耗 → 用完再洗牌，避免跨輪相鄰重複（單組例外）。混合模式獨立均衡派發題型。
- 隨機來源可注入，用於測試重現；不需加密隨機。題目 ID 與 session ID 保持唯一。
- 練習 A：選取的 MIDI 音先轉音級；要求選取鍵數等於公式音數、音級沒有重複，並與答案集合相等。排序與八度不影響答案。
- 練習 B：原位題目根音最低；解析答案後比對 rootPitchClass 及 type，不可只比音集合（增三和弦存在對稱性）。根音等音可接受。
- UI 狀態：設定 → 未作答 → 已確認（鎖定）→ 下一題／統計；確認需具冪等性，快速連點不可重複計數。
- 語法錯誤不提交；清空或離開未作答題目不計入；明確答錯才加入錯題庫。

### 6.1 V0.3.0 實作

- `quizGenerator.ts` 從全部 96 組和弦產生帶有唯一 ID、題型、根音／類型及原位 MIDI 音的題目，使用可注入的亂數來源。
- `answerEvaluator.ts` 提供練習 A 音級集合判定及錯選、漏選、重複音級分析；練習 B 共用和弦名稱解析器，依題目最低 MIDI 音與和弦類型比對，區別無效輸入及正誤。
- `practiceSession.ts` 以 reducer 管理題目、選音、文字作答、重置、確認、下一題及離開。首次確認才建立 attempt 並鎖定，重複或過期的題目操作不再計入。
- `PracticePage` 及 `PracticeReview` 重用琴鍵和和弦計算元件。練習 A 確認前不標示答案，確認後顯示原位參考鍵及各種作答標記。練習 B 確認前統一標示題目音並停用琴鍵操作，確認後呈現根音和類型辨識結果。
- 本次工作階段 attempts 保留題目 ID、session ID、模式、根音拼寫與音級、類型、正誤、日期及耗時。切換頁面保留已確認紀錄，尚未確認的題目不計數；重新載入頁面清空紀錄。V0.4.0 引入動態題庫與結算，將作答紀錄以每次練習 session 區隔。V0.6.0 已加入持久化、錯題複習與累計統計。

### 6.2 V0.4.0 實作

- `practiceSettings.ts` 定義 A、B、混合題型，根音預設及自訂音級、八類和弦複選、10／20／50／不限題與音名顯示。預設為白鍵七根音、大三／小三、混合、20 題、音名隱藏。
- `PracticeSettingsPage` 即時計算根音／類型組合數，根音或類型未選取時提示並停用開始。設定於開始練習時建立快照。
- `quizGenerator.ts` 由核心引擎資料篩選根音音級及和弦類型，題庫依根音音級＋類型唯一識別。每輪使用 Fisher–Yates 洗牌，保留尚未出題的序列；新輪首題若與前一題相同，和另一題交換。單組題庫可連續出同一和弦。
- 混合題型獨立使用隨機 A/B 配對，每兩題各一種題型，任意累計題數下兩種題型數量差至多一題，各完整題庫輪次均合理分配。
- `practiceSession.ts` 按首次確認成功的 attempt 計數，重置、無效輸入及未確認離開不計數。有限題數達上限後不再生成下一題，先保留最後一題解析，再進入結算；不限題數及有限題數皆可手動結束。每次重練建立新 session ID。
- `PracticeResults` 以本次 session 的 attempts 計算完成題數、正確題數、錯誤題數、正確率及錯題列表，零作答時正確率顯示尚無紀錄。返回設定保留草稿，重練沿用原設定；切換和弦查詢時結束本次練習，返回練習頁可查看結果。
- V0.4.0 開放音名設定及一般出題，V0.5.0 已完成音效功能，錯題出題來源、錯題掌握、持久化紀錄及累計統計已於 V0.6.0 完成。

## 7. 音訊

以 Web Audio API 產生合成琴音／柔和音色，使用 C4–B5 MIDI 值求頻率（A4=440 Hz）。提供 envelope、音量控制、短音、齊奏、分解和弦與取消上次聲音的機制。避免同時播放大量音導致削波。由實際使用者點擊啟用／resume AudioContext；如 Safari 拒絕播放，顯示輕量提示並保持查詢與練習可用。音色初期不承諾真實取樣鋼琴。

### 7.1 V0.5.0 實作

- `services/audio.ts` 提供 MIDI 頻率計算及以低至高排序的播放計畫，使用 triangle 基音與 sine 泛音合成柔和琴音，短時間 attack、decay 及 release 包絡控制振幅。多音依音數衰減以避免削波。
- `PianoAudio` 於播放事件才建立或 resume AudioContext，支援 webkitAudioContext fallback、resume 失敗及逾時降級。播放 generation 防止被取消的 resume 恢復過時音符；停止及離開頁面取消音符並釋放節點。
- `AudioControls` 共用音效開關、音量、齊奏、分解和弦及停止控制。練習 A 未確認時只播放自選音，確認後播放正確和弦，練習 B 播放題目音。
- `NoteNameToggle` 共用音名顯示控制。查詢預設顯示，練習預設隱藏；練習設定加入預設啟用的音效開關。查詢設定於頁面工作階段保留，完整持久化已於 V0.6.0 完成。

## 8. 本機儲存

建議使用 `piano-chord-trainer:v1` 作為命名空間，將 schemaVersion、settings、attempts、review 依需要分設鍵。使用版本化 schema、容錯 JSON 解析與安全預設。統計以 attempt ID 去重；錯題資料由 rootPitchClass + type 聚合，連續答對 2 次標為掌握，後續錯誤重設。注意 LocalStorage 配額、無法寫入或被清除的情況，寫入失敗提示使用者。不得儲存敏感個資。

### 8.1 V0.6.0 實作

- `services/storage.ts` 使用 `piano-chord-trainer:v1` 單一版本化 JSON 鍵，包含 schemaVersion、練習設定、查詢音名／音效／音量及 attempts。解析時驗證根音、類型、日期、耗時及必要欄位，無效紀錄略過並提示；毀損 JSON 安全回復預設，未知較新 schema 不自動覆寫。
- `usePracticeData.ts` 集中讀寫 LocalStorage，更新前讀取最新儲存資料，同源 storage 事件同步其他分頁。寫入失敗時保留目前記憶體資料並提示，後續操作可再次寫入。清除的未儲存狀態保留空紀錄，避免重試時恢復已清除資料。
- App 同步呼叫既有純 reducer，只有首次確認建立新 attempt 時才立即寫入儲存資料；以 ID 去重，避免重複計數。跨重載保留已確認的紀錄，未確認題目及進行中的題庫不做續題保存。
- `practiceRecords.ts` 以 attempts 時間順序依根音音級＋類型重建錯題狀態，錯誤次數持續累加；首次錯誤後連續兩次答對掌握，再次出錯重設連續答對數。錯題狀態由已持久化的 attempts 重算，避免另一份狀態資料與紀錄不一致。
- `quizGenerator.ts` 的錯題來源將待複習 ID 與使用者設定交集，出題仍維持既有洗牌機制。後續出題移除已掌握項目，若本次範圍全數掌握則結算；一般來源題庫不受錯題歷史影響。
- `StatisticsPage` 提供根音、和弦類型、題型交集篩選及累計統計、待複習／已掌握狀態、歷史錯誤次數與作答歷史。歷史紀錄每次顯示 20 筆，可逐次展開；清除全部紀錄前需二次確認並保留設定。

## 9. PWA 與 Safari

- Manifest：名稱、短名稱、scope、start_url、standalone 顯示及適用圖示。
- Service Worker：版號化 app shell 快取、同源靜態資源、離線頁或導航回退、更新提示；不可在作答中無預警重載，避免舊快取與新資源混用。
- 根據網站實際部署 base path / scope 設定資源網址；使用 HTTPS，開發可使用 localhost。
- 不依賴外部 CDN、遠端音檔或後端 API 完成核心功能。
- 在 macOS、iPhone、iPad 的 Safari 實機驗證首次載入、安裝入口、離線、重載、橫直向／大小螢幕及音訊解鎖。瀏覽器及系統版本寫入實際驗收報告，見第 12 節。
- Playwright WebKit 可做回歸測試，但不能代替 Safari 實機驗收。

### 9.1 V0.7.0 實作

- `public/manifest.webmanifest` 使用相對 start_url、scope、id 及 standalone 顯示，包含 192／512 px 一般圖示、512 px maskable 圖示；HTML 另提供 180 px Apple Touch Icon 及安全區域 viewport。
- `vite.config.ts` 於正式建置階段收集完整輸出及 public 資源，產生版本雜湊與各檔案 SHA-256，並輸出 `sw.js`。採相對 base，支援根目錄及子目錄部署。
- Service Worker 安裝前下載及驗證完整版本資源，快取名稱隔離各 scope 與版本。驗證失敗不啟用、清理由失敗安裝留下的快取。核心頁面優先使用相同版本 HTML 與對應打包資源，快取不存在時降級至網路；網路亦無法使用時提供導航離線提示。
- 新版本在背景安裝並等待，練習期間禁止更新按鈕。手動更新前檢查其他開啟的同 scope 分頁，僅當安全時允許 activate，且不會對其他分頁自動重載。activate 只移除專案該 scope 的舊快取，保留其他應用的快取。
- `PwaStatus` 於正式建置才註冊 worker，呈現線上／離線、快取準備、安裝方式、更新與失效重試狀態。Cache Storage 被清除後可重新連線驗證並準備資源，LocalStorage 紀錄與音訊失敗延續既有降級。
- 響應式 CSS 補充安全區域（safe area）邊距、窄螢幕更新提示與可換行導覽功能。琴鍵維持區域橫向捲動，不影響頁面整體操作與提交按鈕。
- `playwright.pwa.config.ts` 使用 `tests/pwa/server.mjs` 提供正式建置根目錄、子目錄、斷線與混合資源等測試場景；更新時不修改實際建置。WebKit offline 模擬斷網時驗證頁內使用；另以伺服器拒絕網路連線測試離線導航重載，避開 WebKit 模擬離線導航的內部錯誤。
- 輸出 `dist/` 已可部署至 HTTPS 靜態主機。此專案未設定遠端部署位置，因此公開部署及 Safari 實機安裝入口仍需後續驗收。

## 10. 測試規格

| ID | 驗收項目 | 預期 |
|---|---|---|
| T01 | 12 根音 × 8 類型 | 96 筆根音／類型組合，符合獨立的預期音級及公式資料 |
| T02 | 三和弦與七和弦 | 音數正確、根音偏移為 0、其餘偏移嚴格遞增 |
| T03 | 樂理拼寫 | D♭maj7、C♯aug、F♯dim、Cm7b5 等案例正確 |
| T04 | 解析保留 M/m | CM7 大七、Cm7 小七；C+、C°、Cø7 等別名正確 |
| T05 | 等音與重複題庫 | F♯ / G♭ 等同音級；不重複計數、保留查詢拼寫 |
| T06 | 區別相近類型 | Cdim 非 Cdim7；Cm7b5 非 Cm7；Cmaj7 非 C7 |
| T07 | 鍵盤音域 | 14 白鍵、10 黑鍵、C4–B5 所有答案不超界 |
| T08 | 練習 A | 正確、錯音、漏音、多音、不同八度、重複音級與取消選擇 |
| T09 | 練習 B | 正確、等音、別名、M/m、錯根音與增三歧義 |
| T10 | 出題設定 | 自訂池及 10/20/50/不限題數、無重複輪次、單組與空題庫 |
| T11 | 狀態及統計 | 確認冪等、重置、日期／正確率、錯題掌握及復發 |
| T12 | 儲存與音訊 | 重載、毀損 JSON、寫入失敗、靜音、音訊降級 |
| T13 | Safari 與離線 | 觸控、滑鼠、鍵盤操作、手機版、離線載入及作答 |
| T14 | 無障礙 | 操作可聚焦、鍵位有可讀標籤、回饋不限於顏色 |

V0.1.0 使用 Node.js 內建 node:test 執行單元測試，覆蓋 T01–T06 與 T07 的 MIDI 音域部分，共 102 項測試全部通過。

V0.2.0 驗證紀錄（2026-12-23）：

| 測試 | 結果 |
|---|---|
| 單元測試（含 T07 琴鍵數及黑鍵排列） | 105/105 通過 |
| Playwright WebKit 26.5 查詢與鍵盤介面測試 | 6/6 通過（含全部 96 組文字查詢） |
| T14 鍵位可讀名稱、鍵盤焦點、非顏色標示 | 自動化測試及介面檢查通過 |
| 375 × 812 觸控模擬視窗、橫向捲動與點選 | 通過 |
| TypeScript 型別檢查、Vite 正式建置 | 通過 |

V0.3.0 驗證紀錄（2026-12-23）：

| 測試 | 結果 |
|---|---|
| 單元測試，包含 T08/T09 全部 96 組和弦的雙向判定 | 116/116 通過 |
| Playwright WebKit 26.5 查詢與練習回歸測試 | 12/12 通過 |
| 練習 A 選音、重置、錯選／漏選／重複、原位解析及下一題 | 通過 |
| 練習 B 題目標記、無效輸入、等音、增三和弦最低音判定 | 通過 |
| T11 首次確認冪等性、離開未確認題目與本次紀錄 | 通過 |
| 375 × 812 觸控模擬視窗的查詢、練習 A/B | 通過 |
| TypeScript 型別檢查、Vite 正式建置 | 通過 |

V0.4.0 驗證紀錄（2026-12-23）：

| 測試 | 結果 |
|---|---|
| 單元測試 T01–T10 與 T11 單次 session 相關規格 | 125/125 通過 |
| Playwright WebKit 26.5 介面及查詢／練習回歸測試 | 17/17 通過 |
| 預設 14 組、全部 96 組、自訂去重與空題庫阻擋 | 通過 |
| 洗牌全輪次、跨輪相鄰重複防護、單組、混合題型均衡 | 通過 |
| 10／20／50 題上限、不限手動結束、零作答及結果正確 | 通過 |
| 手機觸控設定、練習、結算及無橫向溢出 | 通過 |
| TypeScript 型別檢查、Vite 正式建置 | 通過 |

V0.5.0 驗證紀錄（2026-12-23）：

| 測試 | 結果 |
|---|---|
| 單元測試（含 T12 頻率、排程、取消與降級） | 128/128 通過 |
| Playwright WebKit 26.5 介面及音訊回歸 | 19/19 通過 |
| 實際 WebKit AudioContext 建立、單音、齊奏與分解音符啟動 | 通過 |
| 靜音、音量為零、顯示音名、模擬音訊不可用 | 通過 |
| TypeScript 型別檢查、Vite 正式建置 | 通過 |

V0.6.0 驗證紀錄（2026-12-23）：

| 測試 | 結果 |
|---|---|
| 單元測試（含 T10、T11、T12 錯題與儲存） | 133/133 通過 |
| Playwright WebKit 26.5 全部介面回歸 | 24/24 通過 |
| 首次確認持久化、重載、統計篩選、掌握及復發 | 通過 |
| 錯題題庫、空錯題提示、清除確認與設定保留 | 通過 |
| 毀損 JSON、資料驗證、LocalStorage 讀寫失敗降級 | 通過 |
| 手機統計、錯題與紀錄操作 | 通過 |
| TypeScript 型別檢查、Vite 正式建置 | 通過 |

V0.7.0 驗證紀錄（2026-12-23）：

| 測試 | 結果 |
|---|---|
| 既有單元及資料、音訊回歸 | 133/133 通過 |
| 既有 WebKit 查詢、練習、音訊及統計回歸 | 24/24 通過 |
| 正式建置 PWA／響應式測試 | 13/13 通過 |
| manifest、圖示尺寸、完整快取、根目錄及子目錄 scope | 通過 |
| 斷網練習與伺服器不可達時重載查詢、練習及紀錄保存 | 通過 |
| 更新等待、其他分頁防護、資源版本不合降級及快取重建 | 通過 |
| iPhone 320×568、390×844、844×390 模擬 | 通過 |
| iPad 768×1024、1024×768 及 macOS 1280×900 模擬 | 通過 |
| 本機 HTTPS（自簽憑證，測試瀏覽器明確允許）Service Worker 控制及離線快取就緒 | 通過 |
| TypeScript 型別檢查、Vite 正式建置 | 通過 |

上述測試使用 macOS 上的 Playwright WebKit 26.5。公開 HTTPS 部署、macOS／iOS／iPadOS Safari 實機安裝、實機聆聽與離線驗收仍待確認。

## 11. 開發及發布流程

- 每項功能先定義測試案例，再實作並驗證。
- 避免零散硬編碼；區分 UI、樂理計算、答案判定、持久化及音訊。
- 每次版本變更同步更新 README、ROADMAP、CHANGELOG（只記錄完成內容）。
- 目前 scripts：dev、test、test:e2e、test:pwa、lint（型別檢查）、build、preview。
- 正式發布前檢查鎖定依賴、建置結果、相對路徑、離線快取更新、使用說明及 Safari 實機結果。


## 12. V1.0.0 正式發布驗收

### 本機驗證結果

| 驗收項目 | 結果 |
|---|---|
| 鎖定依賴安裝、TypeScript 型別檢查、正式建置 | 通過 |
| 單元測試（含 96 組和弦） | 133/133 通過 |
| Playwright WebKit 介面回歸 | 24/24 通過 |
| 正式建置 PWA／響應式測試 | 13/13 通過 |
| macOS 27.0.1（26A434）、Safari 27.0.1（22625.1.29.11.28）本機預覽 | V1.0.0 顯示、Cmaj7 查詢及鍵盤操作通過 |
| Safari 練習 A | C 大三和弦選取 C4、E4、G4，答對並結算 100% |
| Safari 練習 B | C 與 Cm 分別判定正確及錯誤，解析正常，結算 50% |
| Safari 本機離線 | 預覽伺服器不可達時重新載入仍顯示離線資源已就緒，三筆答題紀錄和錯題狀態保留 |
| Safari 音訊 | 已操作單音、齊奏、分解和弦；實機驗收由使用者回報 |
| 正式 HTTPS 網址、有效憑證、實際 scope | 通過，HTTP 301 轉至 HTTPS；GitHub Actions 建置與部署成功，九個正式檔案 SHA-256 與本機一致；Safari 子路徑離線資源就緒 |
| 正式網址 WebKit 自動化離線驗證 | 通過，安全上下文、Service Worker 控制、子路徑 scope、八個應快取資源完全一致；離線查詢／作答、統計及恢復網路後重載保存通過 |
| macOS Safari 加入 Dock、正式網址操作 | 通過，獨立 App 開啟 V1.0.0、離線資源就緒、A 模式 C4/E4/G4 正確、B 模式 Cm 錯誤，重載後兩筆紀錄及 50% 正確率保留；其餘實機項目由使用者回報 |
| iPhone Safari 主畫面安裝、音效、觸控及離線 | 使用者回報整體實測通過，個別裝置版本未提供 |
| iPad Safari 主畫面安裝、音效、觸控及離線 | 使用者回報整體實測通過，個別裝置版本未提供 |

### 正式部署與實機驗收步驟

1. 確認正式部署位置，將完整 `dist/` 發布至該 HTTPS 靜態主機。
2. 從公開網址確認 V1.0.0、HTTPS 憑證、manifest、圖示、Service Worker scope 及離線資源就緒。
3. 在 macOS、iPhone、iPad Safari 記錄裝置及系統版本，測試查詢 Cmaj7、琴鍵互動、單音、齊奏、分解和弦及靜音。
4. 每台裝置各執行 A/B 練習，確認正確／錯誤解析、結算、錯題與統計。iPhone、iPad 分別檢查直向及橫向，確認兩八度均可操作且提交按鈕可達。
5. 使用 Safari 的加入主畫面／加入 Dock 入口安裝，以安裝後的入口連線開啟並等候離線資源就緒。
6. 在已安裝入口斷網後重新開啟，確認查詢、作答與音效仍可用，重開後紀錄保留；完成後恢復網路。
7. 記錄各裝置的實際結果，修復發現的問題並重測；全部通過後更新 README、ROADMAP 和 CHANGELOG 的正式發布狀態。

正式網址：[鋼琴和弦查詢練習](https://evan-liu-0821.github.io/Piano-Chard/)。GitHub Pages 由 `main` 的 `.github/workflows/pages.yml` 執行 Node.js 24、pnpm 鎖定依賴安裝、單元測試、正式建置及部署。首次成功部署見 [GitHub Actions 紀錄](https://github.com/Evan-Liu-0821/Piano-Chard/actions/runs/51338775503)。Mac 已安裝正式網頁 App；兩筆驗收用紀錄已清除並復原預設練習設定。2026-12-24 使用者回報實機驗收通過並確認正式發布。
