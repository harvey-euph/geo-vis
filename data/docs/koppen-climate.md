# 全球柯本—蓋格氣候分類依據與事實記錄 (Köppen–Geiger Climate Facts)

> 對應資料集：`data/labels/koppen-climate.csv`（涵蓋 15 個大國／狹長國 ADM1 細分 + 其餘全球 184 個 ADM0；含底色與簡短 Köppen 代碼懸浮標籤）

---

## 1. 分類基準與參考來源

本資料集依據全球最廣泛採用的 **Köppen–Geiger Climate Classification（柯本—蓋格氣候分類系統）**，並參考：

1. **Peel, Finlayson & McMahon (2007)** — *Updated world map of the Köppen-Geiger climate classification*（確立現代標準分類門檻與經典五色系視覺規範）。
2. **Beck et al. (2018 / 2023)** — *High-resolution (1-km) Köppen-Geiger maps for 1991–2020*（高精度現代氣候基準）。

---

## 2. 五大氣候群與 18 組色票定義

採用經典 Peel / Beck 色系家族（**熱帶＝藍、乾燥＝紅橘黃、溫帶＝綠與地中海黃、大陸性＝青藍與紫、極地＝灰與冰藍**），並針對深海藍地圖微調明度以兼顧可讀性：

| 氣候群 | 變數 / 代碼 | 色碼 | 名稱與判定特徵 |
| :--- | :--- | :---: | :--- |
| **A 熱帶** | `af` / `Af` | `#1d56c4` | **熱帶雨林**：最冷月 ≥ 18°C、全年多雨（最乾月 ≥ 60mm）。 |
| **A 熱帶** | `am` / `Am` | `#2b7de9` | **熱帶季風**：最冷月 ≥ 18°C、受季風影響具短乾季但年雨量極高。 |
| **A 熱帶** | `aw` / `Aw` | `#59a5e8` | **熱帶莽原**：最冷月 ≥ 18°C、乾濕季分明（冬乾夏濕）。 |
| **B 乾燥** | `bwh` / `BWh` | `#d9483b` | **熱帶沙漠**：極度乾旱且年均溫 ≥ 18°C。 |
| **B 乾燥** | `bwk` / `BWk` | `#e28b7c` | **溫帶／冷沙漠**：極度乾旱且年均溫 < 18°C（冬冷）。 |
| **B 乾燥** | `bsh` / `BSh` | `#e08a34` | **熱帶半乾旱（草原）**：半乾旱且年均溫 ≥ 18°C。 |
| **B 乾燥** | `bsk` / `BSk` | `#d9b56a` | **溫帶半乾旱（草原）**：半乾旱且年均溫 < 18°C。 |
| **C 溫帶** | `csa` / `Csa` | `#d4cb46` | **地中海型氣候**：夏乾熱、冬溫濕。 |
| **C 溫帶** | `cfa` / `Cfa` | `#6ec95b` | **副熱帶濕潤**：夏熱、全年有雨、無明顯乾季。 |
| **C 溫帶** | `cfb` / `Cfb` | `#3ca358` | **溫帶海洋性**：冬暖夏涼、全年濕潤。 |
| **C 溫帶** | `cwa` / `Cwa` | `#8cd478` | **夏雨型副熱帶（季風）**：夏熱多雨、冬乾涼。 |
| **C 溫帶** | `cwb` / `Cwb` | `#55ad7a` | **副熱帶高原**：高海拔、夏涼多雨、冬乾（如墨西哥高原、衣索比亞高地、雲南高原）。 |
| **D 大陸** | `dfa` / `Dfa` | `#2dc4c9` | **溫帶大陸性（熱夏）**：冬冷（< 0°C）、夏熱（≥ 22°C）、全年降水。 |
| **D 大陸** | `dfb` / `Dfb` | `#3ba3b8` | **溫帶大陸性（暖夏）**：冬冷、夏溫涼、全年降水。 |
| **D 大陸** | `dfc` / `Dfc` | `#236e7a` | **副極地針葉林（亞寒帶）**：漫長嚴冬、短促涼夏（1–3 個月 ≥ 10°C）。 |
| **D 大陸** | `dwa` / `Dwa` | `#7270c7` | **東亞季風大陸性（熱夏冬乾）**：夏熱多雨、冬寒冷乾燥（華北、北京、山東、遼寧、韓國）。 |
| **D 大陸** | `dwb` / `Dwb` | `#5a58ab` | **東亞季風大陸性（暖夏冬乾）**：夏暖多雨、冬嚴寒乾燥（東北黑龍江、吉林、俄遠東）。 |
| **E 極地** | `et` / `ET` | `#8b95a5` | **苔原／高寒氣候**：最暖月介於 0°C–10°C（北極海岸、青藏高原、高海拔冰緣）。 |
| **E 極地** | `ef` / `EF` | `#c7d2e0` | **冰原氣候**：全年各月均溫 < 0°C（格陵蘭、南極洲）。 |

---

## 3. 15 個大國／狹長國 ADM1 氣候分布事實

### 1. 美國 (`USA`, 56 ADM1)
- **東南副熱帶濕潤 (`Cfa`)**：`Florida`、`Georgia`、`Alabama`、`Mississippi`、`Louisiana`、`South Carolina`、`North Carolina`、`Tennessee`、`Arkansas`、`Virginia`、`Kentucky`、`Oklahoma`、`Texas`、`Maryland`、`Delaware`、`DC`。
- **中西部與東北大陸性 (`Dfa` / `Dfb`)**：玉米帶與中大西洋（`Iowa`、`Illinois`、`Indiana`、`Ohio`、`Missouri`、`Kansas`、`Nebraska`、`Pennsylvania`、`New Jersey`、`Connecticut`、`Rhode Island`、`Massachusetts`、`West Virginia`）屬 `Dfa`；北方大湖與新英格蘭（`Minnesota`、`Wisconsin`、`Michigan`、`North Dakota`、`South Dakota`、`New York`、`Vermont`、`New Hampshire`、`Maine`）屬 `Dfb`。
- **西部乾旱與地中海**：`Arizona`（`BWh`）、`Nevada`（`BWk`）、`New Mexico`、`Utah`、`Colorado`、`Wyoming`、`Montana`、`Idaho`（`BSk`）；`California` 為經典地中海型（`Csa`）；`Washington`、`Oregon` 太平洋西北呈溫帶海洋性（`Cfb`）。
- **熱帶與副極地**：`Hawaii`、`Puerto Rico`、`Guam`、`American Samoa` 等海外領地屬熱帶（`Af` / `Am` / `Aw`）；`Alaska` 廣大內陸為副極地（`Dfc`）。

### 2. 加拿大 (`CAN`, 13 ADM1)
- `Nunavut`：北極苔原（`ET`）。
- `Northwest Territories`、`Yukon`、`Newfoundland and Labrador`：副極地針葉林（`Dfc`）。
- `Ontario`、`Quebec`、`Alberta`、`Saskatchewan`、`Manitoba`、`New Brunswick`、`Nova Scotia`、`Prince Edward Island`：溫帶大陸性暖夏（`Dfb`）。
- `British Columbia`：太平洋沿岸溫帶海洋（`Cfb`）。

### 3. 中國 (`CHN`, 33 ADM1)
- **華南與長江流域 (`Cfa`)**：`Zhejiang`、`Jiangsu`、`Shanghai`、`Anhui`、`Jiangxi`、`Hunan`、`Hubei`、`Fujian`、`Guangdong`（`Guangzhou Province`）、`Guangxi`、`Guizhou`、`Chongqing`、`Sichuan`、`Hong Kong`、`Macau`；`Hainan` 屬熱帶季風（`Am`）；`Yunnan` 屬副熱帶高原（`Cwb`）。
- **華北與東北東亞季風大陸性 (`Dwa` / `Dwb`)**：`Beijing`、`Tianjin`、`Hebei`、`Shandong`、`Henan`、`Shanxi`、`Shaanxi`、`Liaoning` 屬 `Dwa`（冬乾夏熱）；`Heilongjiang`、`Jilin` 屬 `Dwb`（冬嚴寒夏暖）。
- **西北乾旱與青藏高原**：`Xinjiang`（`BWk` 溫帶沙漠）；`Inner Mongolia`、`Gansu`、`Ningxia`（`BSk` 溫帶半乾旱草原）；`Tibet`、`Qinghai`（`ET` 高寒苔原）。

### 4. 巴西 (`BRA`, 27 ADM1)
- **亞馬遜雨林 (`Af` / `Am`)**：`Amazonas`、`Acre`、`Roraima`、`Amapa`（`Af`）；`Para`、`Rondonia`（`Am`）。
- **中西部塞拉多與東北部 (`Aw` / `BSh`)**：`Mato Grosso`、`Mato Grosso do Sul`、`Goias`、`Distrito Federal`、`Tocantins`、`Minas Gerais`、`Maranhao`、`Piaui`、`Rio de Janeiro`、`Espirito Santo`、`Alagoas`、`Sergipe`（`Aw`）；東北部內陸乾旱 Sertão（`Bahia`、`Ceara`、`Pernambuco`、`Paraiba`、`Rio Grande do Norte`）屬 `BSh`。
- **南部溫帶 (`Cfa` / `Cfb`)**：`Sao Paulo`、`Parana`、`Santa Catarina`、`Rio Grande do Sul` 屬 `Cfa`。

### 5. 澳洲 (`AUS`, 9 ADM1)
- `Western Australia`、`South Australia`：內陸廣大熱帶沙漠（`BWh`）。
- `Northern Territory`、`Queensland`：北部熱帶莽原與內陸半乾旱（`BSh` / `Aw`）。
- `New South Wales`、`ACT`：副熱帶濕潤與暖溫帶（`Cfa`）。
- `Victoria`、`Tasmania`：溫帶海洋性（`Cfb`）。

### 6. 印度 (`IND`, 36 ADM1)
- `Rājasthān`：塔爾熱帶沙漠（`BWh`）；`Gujarāt`、`Haryāna`、`Punjab`、`Delhi` 偏半乾旱／季風過渡（`BSh` / `Cwa`）。
- `Kerala`、`Goa`、`Andaman and Nicobar Islands`、`Lakshadweep`：熱帶季風（`Am`）。
- **德干與南部 (`Aw`)**：`Mahārāshtra`、`Karnātaka`、`Tamil Nādu`、`Andhra Pradesh`、`Telangāna`、`Odisha`、`Chhattīsgarh`、`Jhārkhand`、`West Bengal`、`Tripura`、`Mizoram`、`Puducherry`。
- **恒河平原與東北 (`Cwa`)**：`Uttar Pradesh`、`Bihār`、`Madhya Pradesh`、`Assam`、`Meghālaya`、`Manipur`、`Nāgāland`、`Arunāchal Pradesh`。
- **喜馬拉雅高寒**：`Ladākh`（`BWk` 高寒沙漠）；`Jammu and Kashmīr`、`Himāchal Pradesh`、`Uttarākhand`、`Sikkim`（`Cwb` / `Dfb` / `ET`）。

### 7. 阿根廷 (`ARG`, 23 ADM1)
- **東北與潘帕斯 (`Cfa`)**：`Misiones`、`Corrientes`、`Entre Ríos`、`Buenos Aires`、`Santa Fe`、`Córdoba`、`Chaco`、`Formosa`。
- **西北與中西部半乾旱 (`BSh` / `BSk` / `BWk`)**：`Santiago del Estero`、`Tucumán`、`Salta`（`Cwa` / `BSh`）；`La Pampa`、`San Luis`、`Catamarca`、`La Rioja`、`Jujuy`（`BSk`）；`San Juan`、`Mendoza`（`BWk`）。
- **巴塔哥尼亞與火地島**：`Neuquén`、`Río Negro`、`Chubut`、`Santa Cruz`（`BWk` / `BSk` 溫帶冷乾旱）；`Tierra del Fuego`（`ET` 亞南極苔原）。

### 8. 俄羅斯 (`RUS`, 83 ADM1)
- **北極海岸苔原 (`ET`)**：`Chukotka`、`Nenets`、`Yamalo-Nenets`。
- **西伯利亞與北方泰加林 (`Dfc`)**：`Sakha Republic`、`Krasnoyarsk`、`Magadan`、`Kamchatka`、`Murmansk`、`Arkhangelsk`、`Komi`、`Karelia`、`Khanty-Mansiysk`、`Irkutsk`、`Tomsk`、`Khabarovsk`、`Amur`、`Zabaykalsky`。
- **歐俄與西西伯利亞核心 (`Dfb` / `Dfa`)**：莫斯科、聖彼得堡、烏拉爾、伏爾加中上游、西西伯利亞南部多屬 `Dfb`；歐俄最南端（`Rostov`、`Volgograd`、`Stavropol`、`Astrakhan`）轉向 `Dfa` 與 `BSk`（`Kalmykia`）。
- **黑海暖濕帶 (`Cfa`)**：`Krasnodar Krai`、`Adygea`。

### 9. 墨西哥 (`MEX`, 32 ADM1)
- **北部沙漠 (`BWh` / `BWk` / `BSh`)**：`Sonora`、`Baja California`、`Baja California Sur`（`BWh`）；`Chihuahua`、`Coahuila`、`Durango`、`Zacatecas`、`San Luis Potosi`、`Nuevo Leon`、`Aguascalientes`（`BSh` / `BSk`）。
- **中部高原 (`Cwb` / `Cwa`)**：`Mexico City (Distrito Federal)`、`Mexico`、`Puebla`、`Tlaxcala`、`Hidalgo`、`Michoacan`、`Guanajuato`、`Queretaro`、`Jalisco`、`Morelos`。
- **南部與沿海熱帶 (`Aw` / `Am`)**：`Yucatan`、`Quintana Roo`、`Campeche`、`Guerrero`、`Oaxaca`、`Sinaloa`、`Nayarit`、`Colima`（`Aw`）；`Tabasco`、`Chiapas`、`Veracruz`（`Am`）。

### 10. 南非 (`ZAF`, 9 ADM1)
- `Northern Cape`（`Nothern Cape`）：`BWh`（卡拉哈里／納馬誇蘭乾燥區）。
- `Western Cape`：`Csa`（開普敦經典地中海型氣候）。
- `Limpopo`、`North West`：`BSh`；`Free State`：`BSk`。
- `Gauteng`、`Mpumalanga`：`Cwb`（高地草原）；`KwaZulu-Natal`：`Cfa`；`Eastern Cape`：`Cfb`。

### 11. 哈薩克 (`KAZ`, 16 ADM1)
- 北部糧倉（`North Kazakhstan`、`Kostanay`、`Akmola`、`Astana`、`Pavlodar`、`East Kazakhstan`）：`Dfb` 溫帶大陸性。
- 中部與西北部（`Karaganda`、`Aktobe`、`West Kazakhstan`、`Almaty Region`、`South Kazakhstan`、`Jambyl`）：`BSk` 溫帶半乾旱草原。
- 裡海與鹹海盆地（`Atyrau`、`Mangystau`、`Kyzylorda`）：`BWk` 溫帶冷沙漠。

### 12. 智利 (`CHL`, 16 ADM1，使用 `CHL::*` 展開)
- **北部阿塔卡馬沙漠**：`Arica y Parinacota`、`Tarapacá`、`Antofagasta`、`Atacama` 為溫帶冷沙漠 (`BWk`)，`Coquimbo` 過渡為半乾旱 (`BSk`)。
- **中部地中海型 (`Csa`)**：`Valparaíso`、`Santiago`、`O'Higgins`、`Maule`、`Ñuble`、`Biobío`。
- **中南部溫帶海洋 (`Cfb`)**：`La Araucanía`、`Los Ríos`、`Los Lagos`、`Aysén`。
- **極南端苔原 (`ET`)**：`Magallanes`。

### 13. 印尼 (`IDN`, 34 ADM1，使用 `IDN::*` 展開)
- **赤道雨林基底 (`Af`)**：蘇門答臘、加里曼丹、巴布亞、摩鹿加與蘇拉威西中北部。
- **季風帶 (`Am`)**：爪哇全島（萬丹、雅加達、西／中／東爪哇、日惹）、峇里與蘇拉威西南部／東南部。
- **乾季明顯之小巽他群島 (`Aw`)**：`West Nusa Tenggara`、`East Nusa Tenggara`。

### 14. 日本 (`JPN`, 47 ADM1，使用 `JPN::*` 展開)
- **副熱帶濕潤基底 (`Cfa`)**：本州大部、四國、九州。
- **豪雪寒溫帶大陸性 (`Dfb`)**：`Hokkaido`、`Aomori`、`Iwate`、`Akita`、`Yamagata`、`Nagano`。
- **熱帶島嶼 (`Af`)**：`Okinawa Prefecture`。

### 15. 秘魯 (`PER`, 26 ADM1，使用 `PER::*` 展開)
- **沿海沙漠 (`BWh` / `BWk` / `BSh`)**：秘魯涼流造成極端乾燥海岸（`Piura` 至 `Ica` 為 `BWh`，`Arequipa`／`Moquegua`／`Tacna` 為 `BWk`，最北 `Tumbes` 為 `BSh`）。
- **安地斯高原 (`Cwb` / `ET`)**：中部山地各省屬副熱帶高原 (`Cwb`)，的喀喀湖所在 `Puno` 屬高寒苔原 (`ET`)。
- **亞馬遜雨林 (`Af`)**：`Loreto`、`Ucayali`、`Madre de Dios`、`San Martín`、`Amazonas`。

---

## 4. 簡化與對位說明

1. **單一主導氣候代表**：部分面積大或地形起伏劇烈的州／省／國跨越 2–3 種柯本子類（例如加州涵蓋地中海 `Csa` 與東南沙漠 `BWh`、秘魯涵蓋沿海沙漠 `BWh`、安地斯高寒 `ET` 與亞馬遜雨林 `Af`），本資料集取各行政區人口與面積最具代表性的主導氣候代碼。
2. **圖資名稱對位**：延續 `soil-color.csv` 的實檔對位方式，確保 11 個大國全部 337 個 ADM1 皆精準對應 `public/data/by-country/{CODE}/adm1.fgb`。
