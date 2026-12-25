# Geo-Vis (Geographic Visualization)

Geo-Vis 是一套基於 **Next.js 15**、**React 19**、**MapLibre GL** 與 **FlatGeobuf (FGB)** 的高效能地理資訊視覺化系統。具備全球國家與多層級行政區（ADM0 / ADM1 / ADM2）階層下鑽、五大投影幾何變換、3D 真實天文星空背景、雙軌標籤與碰撞偵測系統、首都高亮、選取資訊卡片，以及多區域 Union / Dissolve 拓撲合併與開發者除錯工具。

---

## 📊 現狀總覽與功能完成度 (Feature Status)

目前核心地圖視覺化、互動下鑽、標籤引擎與靜態部署管線皆已達到可用且穩定狀態；部分內容與擴充性模組仍處於雛形或待補齊階段。

| 模組 / 功能 | 完成度 | 狀態 | 說明與目前涵蓋範圍 |
| :--- | :---: | :---: | :--- |
| **五大投影系統與鏡頭校正** | **95%** | ✅ 穩定 | 支援 3D Globe、Equirectangular、Equal Earth、Natural Earth、Web Mercator；內建跨 180° 換日線與海外屬地本土對焦校正 (`bbox-helper.ts`)。 |
| **全球多層級 FGB 圖資與串流** | **98%** | ✅ 穩定 | 單一 **ADM2-First 拓撲合併管線**（由 `geoBoundariesCGAZ_ADM2.geojson` 搭配 `adm2-patches.geojson` 向上消界生成 ADM1 與 ADM0，保證三層邊界 100% 密合）；涵蓋 **218 ADM0 / 3,201 ADM1 / 49,233 ADM2**，按國按需串流、6 併發視窗優先載入、自動回收記憶體與 O(1) `Float64Array` 空間命中索引。 |
| **互動下鑽與國家搜尋** | **95%** | ✅ 穩定 | 預設點擊廣域下鑽 (`wide-click`)，支援 CSV 目標「**僅於母區巢狀下縮（Nested Selective Drilldown）**」（如首都圖層僅展開首都所屬省分至 ADM2）；Dev 模式提供 6 種互動模式與多選 (`Shift+Click`)。 |
| **URL 初始化與即時雙向回寫** | **98%** | ✅ 穩定 | 支援 `proj`、`lat`、`lon`、`ratio`、`target`（`_` 取代空白無 `%20`）、`label`、`dev`；支援 CSV `@goto` 自動飛移視角，採 last-event-wins 規則無刷新回寫 URL。 |
| **3D 真實天文星空背景** | **95%** | ✅ 穩定 | 獨立 Canvas 60/120fps 同步相機；含 **61 顆** BSC5/Hipparcos 亮星、**7 組**導航星座連線、銀河星塵帶與大氣雷利散射光暈。 |
| **區域標籤、填色與可拖曳圖例** | **95%** | ✅ 穩定 | 內建 **35 套 CSV 專題資料集**（國旗、左右駕、街景、土壤、氣候、全球文字、停止牌、電話格式與 13 國區碼、巴西 DDD、西班牙路碼、歐洲斑馬線、美國 56 州公路牌與前車牌、辨識植物品種、全球首都、台灣邦交與入境難度等）；支援三欄制（區域／底色／文字或圖片）、`*` 萬用覆寫、`|` 幾何聯集、`@legend: true` 可拖曳圖例視窗與面積權重碰撞偵測。 |
| **多區域 Union / Dissolve 與 Dev 除錯** | **90%** | ✅ 可用 | 支援 `Separated / Grouped / Dissolved` 三態循環、4 組預設聯盟範本、多邊形頂點檢視器 (`P`)、異常跨度偵測與 2-opt 拓撲自動解結 (`T`)。 |
| **國家首都高亮標示** | **80%** | ✅ 可用 | 內建 **123 國** `CAPITAL_MAP`（支援 ADM1 首都與 ADM2 隸屬首都雙層對應），選取國家時以琥珀金高亮並於 HUD 顯示 `★` 徽章。<br>🔸 *待擴充*：補齊剩餘中小型國家首都資料。 |
| **選取資訊面板與短文卡片** | **45%** | 🚧 進行中 | 右側滑出式面板 (`SelectedInfoPanel`) 與互動式下鑽麵包屑已完成。<br>🔸 *待完成*：`story-cards.ts` 目前為**佔位短文**，尚未接入真實文章／知識卡片資料源。 |
| **自動化測試覆蓋** | **35%** | 🚧 進行中 | 已有 `npm run check:anchors`（驗證關鍵標籤錨點與卡片輸出）與 TypeScript 型別檢查；尚未建置完整單元測試與 E2E 測試套件。 |

---

## 🏛️ 系統模組化架構 (System Architecture)

前端採用高度模組化拆分，將地圖生命週期、資料串流、投影運算、空間索引、標籤精靈與 UI 檢視元件依職責獨立切分：

```text
src/
├── app/                              # Next.js App Router 頁面進入點
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/                       # UI 組件與地圖模組
│   ├── GeoVisApp.tsx                 # 主應用協調器 (Top-level Coordinator)
│   ├── TopNavigationBar.tsx          # 頂部控制列 (品牌/選項開關、Dev 模式切換、國家搜尋)
│   ├── OptionsWindow.tsx             # 可拖曳浮動選項視窗 (投影、星空、ISO3/CSV 標籤、首都、URL 分享)
│   ├── LegendWindow.tsx              # 可拖曳浮動顏色圖例視窗 (由 CSV `@legend: true` 驅動)
│   ├── LeftHudInspector.tsx          # 左側 HUD (懸停區域屬性、首都徽章、頂點檢查，未懸停自動隱藏)
│   ├── SelectedInfoPanel.tsx         # 右側滑出式選取資訊面板 (互動式下鑽路徑麵包屑、短文卡片)
│   ├── RightDevSidebar.tsx           # 右側 Dev 面板 (Union 群組管理清單、預設聯盟範本)
│   ├── DevUnionToolbar.tsx           # 底部 Dev 工具列 (多選開關、頂點開關、拓撲修復、三態循環)
│   ├── VertexTooltip.tsx             # 幾何頂點懸停資訊卡片與 JSON 複製 Toast
│   ├── hooks/                        # 功能性客製 React Hooks
│   │   ├── useMapSync.ts             # MapLibre 生命週期、事件綁定、即時重繪與 GPU 狀態同步
│   │   ├── useGeoData.ts             # FlatGeobuf 按需載入、視窗邊界判定、記憶體回收與階層約束
│   │   ├── useInteractiveLayers.ts   # 投影後 GeoJSON 構建與 Float64Array 空間命中索引
│   │   ├── useRegionLabels.ts        # ISO3/CSV 雙軌標籤、視窗優先下載與 updateImage 原位替換
│   │   ├── useUnionManager.ts        # 多區域 Union 狀態機 (Separated / Grouped / Dissolved)
│   │   ├── useUrlState.ts            # URL 參數初始化、目標尋路對焦與無 %20 即時回寫
│   │   ├── usePolygonVertices.ts     # 幾何頂點座標提取、內外環識別與異常跨度 (>2°) 偵測
│   │   ├── useStarfieldRender.ts     # 3D 天球天體 Canvas 渲染迴圈 (RAF 60/120fps)
│   │   ├── useWindowDrag.ts          # 選項視窗 Pointer Capture 拖曳與碰撞遮擋偵測
│   │   └── useKeyboardShortcuts.ts   # 全域鍵盤快捷鍵 (ESC, P, T, U)
│   └── map/
│       └── map-layers.ts             # MapLibre Sources、Style Layers 與碰撞偵測配置清單
├── lib/                              # 底層核心演算法與資料處理模組
│   ├── bbox-helper.ts                # 本土主大陸邊界校正、跨 180° 換日線與海外屬地最適化對焦
│   ├── capital-manager.ts            # 全球國家首都 (ADM0 -> ADM1 / ADM2) 映射與徽章解析
│   ├── fgb-loader.ts                 # FlatGeobuf 區塊串流載入、Bounding Box 碰撞與幾何清洗
│   ├── geometry-cleaner.ts           # 2-opt 滑動視窗多邊形自相交反折修復 (Auto-Untangler)
│   ├── hierarchy-manager.ts          # 國家行政階層快取、父子歸屬配對與下鑽展開演算法
│   ├── label-anchors.ts              # ADM0 與屬地旗標落點表（自身、指定 ADM1 預烤中心、固定座標）
│   ├── label-hierarchy-resolver.ts   # CSV 標籤階層約束、聯集解析與面積優先權計算
│   ├── label-manager.ts              # 標籤質心、對數面積 sortKey、Canvas 圖片精靈與快取
│   ├── label-parser.ts               # 標籤 CSV 標頭、Markdown 標籤語法與 target 運算式解析器
│   ├── point-in-polygon.ts           # 點在多邊形內（含內環洞），階層配對與滑鼠命中共用
│   ├── projections.ts                # 五大投影正逆座標轉換、經緯網格與投影外框生成
│   ├── spatial-index.ts              # O(1) 幾何邊界 Float64Array 射線檢測與命中測試
│   ├── starfield.ts                  # BSC5 / Hipparcos 真實星表天球映射、星座與銀河星塵
│   ├── story-cards.ts                # 選取區域短文卡片產生器（目前為佔位內容，預留外部資料源介面）
│   ├── target-resolver.ts            # URL 目標字串階層解析、別名對照與底線/空白轉譯
│   └── union-engine.ts               # 多區域幾何消界 (Dissolve)、邏輯群組與預設聯盟範本
└── types/
    └── geovis.ts                     # 共用 TypeScript 介面、常數與輔助函式定義

data/
├── adm-hierarchy-map.json            # Git 追蹤之 ADM2 -> ADM1 -> ADM0 名稱與階層對照表 (~1.3 MB)
├── adm2-patches.geojson              # Git 追蹤之上游 CGAZ 缺陷修補檔（烏拉圭全境、法國海外省、維多利亞湖國界）
├── geoBoundariesCGAZ_ADM2.geojson    # [gitignore] 原始全球 ADM2 圖資（僅需此單一檔案即可重建全階層）
├── labels/                           # 35 套專題 CSV 資料集、index.json 與本地 SVG 圖示
└── docs/                             # 各專題圖層背後之地理事實與分類依據文件

public/data/
├── metadata.json                     # [gitignore] 全球行政區統計與國家索引（由 preprocess 或 download:data 生成）
├── adm0.fgb                          # [gitignore] 由 ADM2->ADM1->ADM0 消界生成之全球國界 FGB
├── by-country/{CODE}/adm{1,2}.fgb    # [gitignore] 按國家拆分之細部行政區 FGB（按需載入）
└── labels -> ../../data/labels       # 指向 data/labels 的符號連結

scripts/
├── preprocess-data.mjs               # ADM2-First 單一來源拓撲簡化與 ADM2->ADM1->ADM0 合併管線
├── check-label-anchors.mts           # 標籤錨點、CSV 格式與 @legend / @goto 驗證腳本
└── nginx-cmd                         # 獨立 non-root Nginx 靜態服務控制腳本 (支援 Range & CORS)
```

---

## 🧩 核心功能詳解 (Core Features)

### 1. 區域標籤、國旗與碰撞偵測系統 (`useRegionLabels` / `label-*`)
- **雙軌分離機制**：
  - **ISO3 代碼**：作為全層級預設輔助機制；當同時開啟 CSV 標籤資料集時，僅於 CSV 未指向的區域自動補位顯示 ISO3。
  - **CSV 資料集 (`public/data/labels/flags.csv`)**：支援 `@id`、`@nameZh`、`@imageSize` 等標頭、圖片／文字／複合徽章語法，以及聯集運算式（`|` 幾何消界、`||` 邏輯群組、`( )` 巢狀括號）。預設關閉，開啟圖層時才啟動外部圖片下載。
- **精準落點校正 (`label-anchors.ts`)**：
  - 針對形狀狹長、彎曲或跨海域導致質心落入海中或鄰國的國家（如 `NOR`、`VNM`、`HRV`、`HTI`、`ISR`、`SOM`、`TJK`、`MHL`）指定內部 ADM1 錨點與首幀預烤座標；對 `GRL`、`TUV` 與非 ADM0 獨立旗標（`HKG`、`MAC`、`PRI`、`NCL`、`ATF`、`FLK`、`PSE`）指定精準座標。
- **高效能串流載入與原位更新**：
  - 依 3D 球面可視半球（前側螢幕內 $\rightarrow$ 前側螢幕外 $\rightarrow$ 球體背面）與螢幕中心距離動態排序下載佇列，轉動視角時自動重排。
  - 32 併發下載並快取於會話記憶體；先以同尺寸佔位精靈佔位，下載完成即透過 MapLibre `updateImage()` 原位替換像素，無需反覆重建 GeoJSON 瓦片。
- **碰撞偵測與面積優先權 (`map-layers.ts` / `computeLabelSortKey`)**：
  - 啟用 MapLibre 原生 `icon-allow-overlap: false`、`icon-ignore-placement: false` 與 `icon-padding: 3`。
  - 透過 `symbol-sort-key` 依「Union 群組 ＞ CSV ADM0 ＞ ISO3 ADM0 ＞ ADM1 ＞ ADM2」搭配對數面積權重排序：遠距視角自動隱藏高密度重疊小國，放大地圖時平滑浮現。

### 2. 多層級互動下鑽與選取資訊面板 (`useGeoData` / `SelectedInfoPanel`)
- **按需串流與記憶體管理**：初始載入 `metadata.json` 與 `adm0.fgb`，僅於視窗進入或點選國家時非同步拉取該國 `adm1.fgb` / `adm2.fgb`，離開後自動釋放未使用的細部圖資。
- **選取資訊面板 (`SelectedInfoPanel`)**：點選區域或群組後由右側滑出，提供可點擊返回上層的互動式下鑽路徑麵包屑，並顯示該區域之短文卡片（`story-cards.ts` 目前為佔位短文，後續將接入外部文章來源）。
- **國家首都高亮 (`capital-manager.ts`)**：選取國家時自動以琥珀金（`#d97706` 填色、`#fbbf24` 邊框）標示首都本身（如台北、東京、華盛頓特區）或首都所屬之一級行政區（如烏干達中部區、英國英格蘭、加拿大安大略省），下鑽至 ADM2 時再精準標示首都本體。

### 3. 多投影變換與 3D 天文星空 (`projections.ts` / `starfield.ts`)
- 內建五大投影即時無縫切換，搭配自動投影轉換之經緯網格（Graticule）與投影邊界外框（Envelope）。
- 3D 地球視角下提供獨立 Canvas 星空引擎：依據真實赤經赤緯呈現 61 顆亮星（含光譜色溫與視星等）、7 個主要導航星座連線、帶狀銀河星塵與大裂縫暗星雲，以及可開關的雷利散射大氣輝光。

### 4. 開發者拓撲與 Union 工具 (`useUnionManager` / `geometry-cleaner.ts`)
- 在 URL 加上 `?dev=true` 即可啟用開發者模式：
  - **三態 Union 循環**：選取 2 個以上區域可循環切換 `Separated`（獨立）$\rightarrow$ `Grouped`（邏輯連動群組）$\rightarrow$ `Dissolved`（`polygon-clipping` 幾何消界融合），並提供 4 組預設聯盟（北歐五國、荷比盧、伊比利半島、波羅的海三國）。
  - **幾何頂點檢視 (`usePolygonVertices`)**：顯示已選取區域的外環/內環頂點、標示 >2° 異常跨度跳點，點擊頂點可一鍵複製完整除錯 JSON。
  - **拓撲自動解結 (`geometry-cleaner.ts`)**：2-opt 局部自相交反折修復演算法，可在執行期切換開關檢視差異。

---

## 📌 URL 初始化參數規格 (URL Initialization)

Geo-Vis 支援從網址 URL Query Parameters 快速初始化投影法、視角座標、倍率與選取目標。

### 1. 投影模式 (`proj`)

| ENUM 值 | 投影名稱 | 說明 |
| :--- | :--- | :--- |
| `globe` | **3D 地球 (3D Globe)** | **預設值**。真實三維球體視角，支援自轉、俯仰傾角與擬真宇宙星空背景。 |
| `equirectangular` | **等距圓柱投影 (Equirectangular)** | Plate Carrée。經線與緯線皆為平行直線，緯度間距相等，適合座標直接對照。 |
| `equalEarth` | **Equal Earth 等面積偽圓柱投影** | 保持全球各區域真實相對面積比例，高緯度陸地不變形放大（相容 `equal-earth`、`equal_earth`）。 |
| `naturalEarth` | **Natural Earth 自然地球投影** | 折衷偽圓柱投影，外觀圓潤平滑，形狀與面積呈現高度均衡（相容 `natural-earth`、`natural_earth`）。 |
| `mercator` | **Web Mercator 正軸等角圓柱投影** | 標準網路地圖等角投影，保持局部角度與方向正確。 |

### 2. 視角中心與縮放倍率 (`lat`, `lon`, `ratio`)

| 參數 | 類型 / 範圍 | 說明 |
| :--- | :--- | :--- |
| `lat` | 浮點數 (`-90` ~ `90`) | 緯度座標（Latitude） |
| `lon` | 浮點數 (`-180` ~ `180`) | 經度座標（Longitude，亦支援別名 `lng`） |
| `ratio` | 浮點數 (`0.8` ~ `14`) | 縮放倍率（Zoom Ratio，亦支援別名 `zoom`） |

- **只有 `target`（無指定 `lat`/`lon`）**：相機會自動平滑飛躍並縮放至該目標區域之邊界範圍（對跨 180° 換日線與擁極遠海外屬地之國家自動對焦主大陸）。
- **同時提供 `target` 與 `lat`/`lon`**：高亮選取目標並將鏡頭精確移動至指定座標與倍率。

### 3. 目標行政區選取與定位 (`target`)

```text
target=ADM0[::ADM1][::ADM2]
```

> **命名規範**：為避免網址出現 `%20`，名稱中的空白字元一律以底線 `_` 取代（例如 `TWN::Hsinchu_County`），解析器會自動轉譯比對。

- **第一層 (ADM0)**：國家 ISO3 代碼、英文名稱或 shapeID（如 `TWN`、`Taiwan`、`United_States`、`ADM0_TWN`，不分大小寫）。
- **第二層 (ADM1，選填)**：一級行政區名稱、slug 或 shapeID（如 `TWN::Hsinchu_County`、`USA::California`）。
- **第三層 (ADM2，選填)**：二級行政區名稱、slug 或 shapeID（如 `TWN::Hsinchu_County::Zhubei_City`）。
- **跨層速查**：亦支援 `target=TWN::Zhubei_City` 或 `target=TWN::::Zhubei_City`，自動反查所屬 ADM1。

### 4. 開發者模式 (`dev`)

| 參數 | 值 | 說明 |
| :--- | :--- | :--- |
| `dev` | `true` 或 `1` | 開啟開發者模式（互動模式切換、Union 面板與工具列、頂點檢視、拓撲修復） |

### 5. URL 即時回寫 (Live URL State Writeback)
- 相機移動/縮放時自動將 WGS84 經緯度與倍率回寫至 `lat`、`lon`、`ratio`（具防抖動節流）。
- 點擊選取或下鑽區域時自動同步 `target`；取消選取或按 <kbd>ESC</kbd> 時自動移除 `target`。
- 透過 `window.history.replaceState` 實現，完全不觸發頁面重載。

---

## ⌨️ 快捷鍵清單 (Keyboard Shortcuts)

在網頁任意處（未聚焦於輸入框時）可直接操作：

| 快捷鍵 | 動作說明 | 作用範圍 |
| :--- | :--- | :--- |
| <kbd>ESC</kbd> | 若選項視窗開啟則優先關閉；否則**清除所有選取狀態與固定下鑽** | 全局 |
| <kbd>U</kbd> / <kbd>u</kbd> | **三態循環切換 Union 狀態**：`Grouped` $\rightarrow$ `Dissolved` $\rightarrow$ `Separated` | Dev 模式（選取 2 區以上） |
| <kbd>P</kbd> / <kbd>p</kbd> | **開關多邊形幾何頂點（Polygon Point）圖層** | Dev 模式 |
| <kbd>T</kbd> / <kbd>t</kbd> | **開關拓撲自動解結（Auto-Untangler / Auto-Fix Topology）** | Dev 模式 |
| <kbd>Shift</kbd> + 點擊 | **多選累加選取模式**，可直接複選多個行政區進行 Union 合併 | 全局 |

---

## 🔗 URL 範例 (Examples)

| 情境 | URL 範例 |
| :--- | :--- |
| **預設 3D 地球視角** | `http://localhost:8080/` |
| **切換至 Equal Earth 投影** | `http://localhost:8080/?proj=equalEarth` |
| **定位並選取台灣 (ADM0)** | `http://localhost:8080/?target=TWN` |
| **下鑽選取新竹縣 (ADM1，無 %20)** | `http://localhost:8080/?target=TWN::Hsinchu_County` |
| **下鑽選取竹北市 (ADM2，無 %20)** | `http://localhost:8080/?target=TWN::Hsinchu_County::Zhubei_City` |
| **指定經緯度座標與倍率** | `http://localhost:8080/?lat=25.0330&lon=121.5654&ratio=7.5` |
| **投影 + 選取目標 + 開發模式** | `http://localhost:8080/?proj=naturalEarth&target=TWN::Hsinchu_County&dev=true` |

---

## 🚀 新手快速開始與資料初始化（Fresh Clone Guide）

因為處理後的二進位地理圖資（`public/data/*.fgb`、`by-country/`）與原始 GeoJSON 體積較大，皆排除於 Git 之外（`.gitignore`）。重新 `git clone` 本專案後，請先安裝相依套件並**任選以下一種方式**取得地理圖資：

```bash
git clone https://github.com/harvey-euph/geo-vis.git
cd geo-vis
npm install
```

### 方式 A：直接下載預處理好的 FGB 壓縮包（推薦，約 10 秒完成）

直接從本專案 GitHub Release (`data-v1`) 下載已預處理好的 `geo-data.tar.xz` 並解壓至 `public/data/`：

```bash
npm run download:data
```

完成後即可直接啟動開發伺服器或建置：

```bash
npm run dev        # 本機開發模式 (http://localhost:3000)
# 或
npm run build && npm run nginx:start   # 靜態匯出並以 Nginx 啟動 (http://localhost:8080)
```

---

### 方式 B：從單一原始 ADM2 圖資從頭重建（ADM2-First 單一來源管線）

本專案已改為 **ADM2-First 單一來源架構**：只需一份原始 **ADM2** 檔案，透過 Git 內建的階層對照表 [`data/adm-hierarchy-map.json`](data/adm-hierarchy-map.json) 與 `mapshaper` 拓撲消界，依序生成 **`ADM2` → `ADM1` → `ADM0`**。好處是**三層邊界 100% 密合**，且修正上游 geoBoundaries CGAZ 中國／阿根廷／秘魯等國 ADM1 原始省界過於粗糙的問題。

1. **下載原始 ADM2 圖資**：
   - 前往 [geoBoundaries Global Composites (CGAZ) 下載頁](https://www.geoboundaries.org/downloadCGAZ.html)（來源：`wmgeolab/geoBoundaries`），下載 **ADM2 (GeoJSON)**：`geoBoundariesCGAZ_ADM2.geojson`（約 550 MB；**不需要**下載 ADM0 或 ADM1）。
   - 將檔案放至：
     ```text
     data/geoBoundariesCGAZ_ADM2.geojson
     ```
2. **執行單一來源前處理管線**（約 20 秒）：
   ```bash
   npm run preprocess
   ```
   此指令會依序執行：
   - 以 `mapshaper` 對 `geoBoundariesCGAZ_ADM2.geojson` 做一次全域拓撲對齊與簡化（`snap=0.001°`, `dp interval=0.004°`）。
   - 依 `data/adm-hierarchy-map.json` 為每個 ADM2 標註所屬 `ADM1` / `ADM0`，並輸出 218 國的 `public/data/by-country/{CODE}/adm2.fgb`。
   - 直接將簡化後的 ADM2 拓撲合併（`-dissolve`）產生邊界完全貼合的 `public/data/by-country/{CODE}/adm1.fgb`。
   - 再將 ADM1 拓撲合併產生 `public/data/adm0.fgb` 與 `public/data/metadata.json`。
3. **（若需更新 GitHub Pages 線上版圖資）重新打包 Release 壓縮包**：
   ```bash
   npm run package:data
   ```
   將生成的 `geo-data.tar.xz` 上傳至 GitHub Release `data-v1` 的 **Attach binaries** 區塊（GitHub Actions 每次推送 `main` 時會自動下載該檔並部署至 GitHub Pages）。

---

## 🛠️ 開發、驗證與建置指令

### 啟動本機開發伺服器
```bash
npm run dev
```

### 驗證型別與標籤錨點
```bash
# TypeScript 靜態型別檢查
npx tsc --noEmit

# 驗證 ADM0/ADM1 標籤落點、全部 35 套 CSV 格式、@goto 與 @legend 標頭
npm run check:anchors
```

### 地理圖資取得與預處理
```bash
# 方式 A：從 GitHub Release (data-v1) 下載預處理好的 FGB 圖資
npm run download:data

# 方式 B：從 data/geoBoundariesCGAZ_ADM2.geojson 重建全部 ADM2 -> ADM1 -> ADM0 圖資
npm run preprocess

# 打包 public/data/ 成 geo-data.tar.xz（供上傳 GitHub Release data-v1）
npm run package:data
```

### 生產環境靜態匯出建置 (`out/`)
```bash
npm run build
```

### Nginx 服務控制 (自建獨立 non-root 執行緒，支援 HTTP Range 與 CORS)
```bash
# 啟動或重啟 Nginx 以載入最新 out/ 靜態資源
npm run nginx:start
# 或 ./scripts/nginx-cmd start

# 檢查 Nginx 運行狀態
npm run nginx:status

# 停止 Nginx
npm run nginx:stop
```
