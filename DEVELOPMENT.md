# 開發規範（Development Guide）

日期：2026-12-23｜規格目標：V1.0.0｜狀態：V0.1.0 核心引擎已實作

## 1. 技術架構

採 React + TypeScript + Vite 的前端靜態網站，使用 SVG 或可等效呈現真實黑白鍵的 HTML/CSS 組件、Web Audio API、LocalStorage、Service Worker、Web App Manifest。初版無伺服器及登入。V0.1.0 採 React 19.2.3、TypeScript 5.9.3、Vite 7.3.1 與 pnpm 11.25.0，依賴版本鎖定於 pnpm-lock.yaml。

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
│   │   ├── quizGenerator.ts
│   │   └── answerEvaluator.ts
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

## 6. 練習生成與判定

- 設定 → 在所選根音 × 類型生成去重題庫 → Fisher–Yates 洗牌 → 逐題消耗 → 用完再洗牌，避免跨輪相鄰重複（單組例外）。混合模式獨立均衡派發題型。
- 隨機來源可注入，用於測試重現；不需加密隨機。題目 ID 與 session ID 保持唯一。
- 練習 A：選取的 MIDI 音先轉音級；要求選取鍵數等於公式音數、音級沒有重複，並與答案集合相等。排序與八度不影響答案。
- 練習 B：原位題目根音最低；解析答案後比對 rootPitchClass 及 type，不可只比音集合（增三和弦存在對稱性）。根音等音可接受。
- UI 狀態：設定 → 未作答 → 已確認（鎖定）→ 下一題／統計；確認需具冪等性，快速連點不可重複計數。
- 語法錯誤不提交；清空或離開未作答題目不計入；明確答錯才加入錯題庫。

## 7. 音訊

以 Web Audio API 產生合成琴音／柔和音色，使用 C4–B5 MIDI 值求頻率（A4=440 Hz）。提供 envelope、音量控制、短音、齊奏、分解和弦與取消上次聲音的機制。避免同時播放大量音導致削波。由實際使用者點擊啟用／resume AudioContext；如 Safari 拒絕播放，顯示輕量提示並保持查詢與練習可用。音色初期不承諾真實取樣鋼琴。

## 8. 本機儲存

建議使用 `piano-chord-trainer:v1` 作為命名空間，將 schemaVersion、settings、attempts、review 依需要分設鍵。使用版本化 schema、容錯 JSON 解析與安全預設。統計以 attempt ID 去重；錯題資料由 rootPitchClass + type 聚合，連續答對 2 次標為掌握，後續錯誤重設。注意 LocalStorage 配額、無法寫入或被清除的情況，寫入失敗提示使用者。不得儲存敏感個資。

## 9. PWA 與 Safari

- Manifest：名稱、短名稱、scope、start_url、standalone 顯示及適用圖示。
- Service Worker：版號化 app shell 快取、同源靜態資源、離線頁或導航回退、更新提示；不可在作答中無預警重載，避免舊快取與新資源混用。
- 根據網站實際部署 base path / scope 設定資源網址；使用 HTTPS，開發可使用 localhost。
- 不依賴外部 CDN、遠端音檔或後端 API 完成核心功能。
- 在 macOS、iPhone、iPad 的 Safari 實機驗證首次載入、安裝入口、離線、重載、橫直向／大小螢幕及音訊解鎖。瀏覽器及系統版本寫入實際驗收報告；目前尚無測試結果。
- Playwright WebKit 可做回歸測試，但不能代替 Safari 實機驗收。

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

V0.1.0 使用 Node.js 內建 node:test 執行單元測試，覆蓋 T01–T06 與 T07 的 MIDI 音域部分，共 102 項測試全部通過。實際琴鍵數及排列、後續完整 UI、整合測試、Playwright 與 Safari 實機驗收依後續里程碑執行。

## 11. 開發及發布流程

- 每項功能先定義測試案例，再實作並驗證。
- 避免零散硬編碼；區分 UI、樂理計算、答案判定、持久化及音訊。
- 每次版本變更同步更新 README、ROADMAP、CHANGELOG（只記錄完成內容）。
- 目前 scripts：dev、test、lint（型別檢查）、build、preview。test:e2e 等待 UI 里程碑建立。
- 正式發布前檢查鎖定依賴、建置結果、相對路徑、離線快取更新、使用說明及 Safari 實機結果。
