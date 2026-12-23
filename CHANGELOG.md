# 更新紀錄（Changelog）

本文件紀錄實際發生的專案變更。產品版本採語意化版本（SemVer）；尚未完成的功能列於 Unreleased 或 ROADMAP，而非已發布版本。

## [Unreleased]

- V0.2.0 和弦查詢頁與共用兩八度鋼琴鍵盤。

## [0.1.0] — 2026-12-23

### Implemented

- 建立 React、TypeScript、Vite 專案及 pnpm lockfile。
- 建立八種和弦定義、名稱解析、等音根音識別、樂理拼寫、原位 MIDI 計算及 96 組題庫。
- 建立版本首頁，完成 102 項單元測試、TypeScript 型別檢查與正式建置。

### 規格制定紀錄

### Added

- 建立專案的五份 Markdown 規劃文件：README、PRODUCTSPEC、ROADMAP、DEVELOPMENT、CHANGELOG。
- 定義 Safari 自用 PWA 的功能架構，包括和弦查詢、琴鍵圖、練習 A/B、設定、音訊及錯題統計。
- 定義初始八種和弦的符號、公式、半音偏移、別名及樂理拼寫規則。
- 規劃十二根音 × 八種和弦共 96 組根音／類型組合，以及後續測試與版本里程碑。

### Changed

- 依本次需求，將原先初版規劃的五種和弦（60 組）擴充為八種（96 組）。
- 增三和弦、減三和弦、半減七和弦提前至 V0.1.0 納入核心引擎，並同步納入初版查詢及雙向練習。
- V1.1.0 的候選擴充改為全減七、sus2/sus4 等尚未包含的和弦。
- 明確定義增三和弦在鍵位辨識題的根音取最低音，避免對稱音集合造成歧義。

### 尚未實作

- 查詢／練習 UI、音訊、統計、PWA 與 Safari 相容性測試。
- 尚未部署至線上環境。

未來計畫及驗收條件詳見 [ROADMAP.md](ROADMAP.md) 與 [PRODUCTSPEC.md](PRODUCTSPEC.md)。
