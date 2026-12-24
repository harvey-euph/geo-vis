# Geo-Vis 專案

- [x] 支援 URL 初始化
    - [x] dev mode (dev=true)
    - [x] 經緯度座標置中及縮放倍率調整 (lat={}&lon={}&ratio={})
    - [x] selected 狀態 (target={})，找出好的方式可以定位任意 ADM{1,2,3}，應該可以用 ADM0[::ADM1][::ADM2] 的方式快速定位（空白轉 '_' 如 TWN::Hsinchu_County，避免 %20）
    - [x] 投影模式 (proj={}: 列出 ENUM 寫在 README.md)

- [ ] 優化多邊形聯集引擎 (`src/lib/union-engine.ts`) 效能與防當機
    - **背景問題**：`alignFeaturesForUnion()` 的頂點去重與 T 型接點補點皆為 $O(V^2)$ 線性掃描，且 `computeDissolvedGeometry()` 目前只用 `features.length > 15` 判斷是否走快速路徑，未考量總頂點數（例如加拿大 11 省聯集含 Nunavut 單獨 47,928 頂點、總計 97,792 頂點，會直接鎖死瀏覽器主執行緒）。
    - [ ] `computeDissolvedGeometry()` 新增「總頂點數門檻」（如 `totalVertices > 15000` 改走 `snapFeaturesForFastUnion`，避免高解析度／極區破碎海岸線卡死或被 `0.018°` 粗吸附捏壞小島與峽灣）。
    - [ ] `alignFeaturesForUnion()` 改用 **2D 空間網格雜湊（Spatial Grid Hash）** 降為 $O(V)$：
        - 網格 key 用整數打包（避免 `${gx},${gy}` 產生大量暫時字串觸發 GC）。
        - 第一輪查詢周圍 3×3 格（若需與原本 bit-for-bit 等價，候選點取最小插入索引）。
        - 第二輪補 T 型接點必須用 **DDA／線段步進**只查線段經過的格子（不可直接掃描整塊 BBox，避免跨多度數斜邊或 ±180° 反子午線造成網格數爆炸）。
    - [ ] （進階／可選）若未來需要對近 10 萬頂點執行 `|` 聯集且完全不掉幀，需將 `polygonClipping.union()` 移入 Web Worker 或改為離線預先算好聯集幾何。
