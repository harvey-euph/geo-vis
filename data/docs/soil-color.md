# 全球常見土壤顏色依據與地理事實記錄 (Soil Color Facts)

> 對應資料集：`data/labels/soil-color.csv`（涵蓋 15 個大國／狹長國 ADM1 細分 + 其餘全球 184 個 ADM0）

---

## 1. 分類基準與參考來源

本資料集以**表土／路側剖面常見自然視覺色**為核心，綜合以下土壤學與地理標準進行歸類：

1. **USDA Soil Taxonomy（美國農業部土壤分類系統 12 大土綱）**：
   - 依氣候、風化程度與母質劃分 Oxisols、Ultisols、Mollisols、Aridisols、Andisols、Alfisols、Spodosols、Vertisols、Gelisols、Inceptisols、Entisols 等。
2. **FAO / IUSS WRB（世界土壤資源參考基準）**：
   - Ferralsols（磚紅壤）、Chernozems（黑鈣土）、Andosols（火山灰土）、Podzols（灰化土）、Cambisols（棕壤）、Fluvisols（沖積土）、Cryosols（凍土）等。
3. **Munsell Soil Color Chart（曼塞爾土色卡）**：
   - 土壤成色主要由三大礦物／有機成分決定：
     - **氧化鐵（赤鐵礦 Hematite $\text{Fe}_2\text{O}_3$／針鐵礦 Goethite）**：偏紅、磚紅、赭紅、橘黃（2.5YR–7.5YR）。
     - **腐殖質／有機碳（Humus）與玄武岩火山灰**：深褐至墨黑（10YR 2/1–3/2）。
     - **石英砂、碳酸鈣（Caliche）、石膏與強烈淋溶矽質層**：淺黃、灰白、淡沙色（10YR–2.5Y 6–7）。

---

## 2. 15 組土色變數與成因對照

| 變數名 | 色碼 | Munsell 參考色相 | 土壤類型與成因 |
| :--- | :---: | :--- | :--- |
| `red_laterite` | `#a8422b` | `2.5YR 4/8` | **磚紅壤／深紅土（Oxisols / Ultisols / Ferralsols）**：高溫多雨造成矽酸鹽強烈淋溶，殘留高濃度氧化鐵與氧化鋁，呈鮮明紅褐色或鐵鏽紅。 |
| `red_ochre` | `#b55d38` | `5YR 5/6` | **赭紅土／紅黃壤／地中海紅土（Terra Rossa）**：中度至高度風化氧化鐵富集土、石灰岩溶蝕殘留紅土，色調介於磚紅與黃褐之間。 |
| `desert_orange` | `#c9864c` | `7.5YR 6/6` | **紅橘沙漠沙（Aridisols / Arenosols）**：乾旱區石英砂顆粒表面覆蓋微薄氧化鐵膜，呈紅橘或赤金色沙丘。 |
| `desert_sand` | `#d4b886` | `10YR 7/4` | **淺黃沙漠砂土（Aridisols / Entisols）**：極端乾旱、幾乎無有機質，由淺色石英砂與岩屑構成。 |
| `arid_pale` | `#bfb39b` | `2.5Y 7/2` | **灰白／鹼性荒漠與石灰岩土（Aridisols / Calcisols）**：降雨稀少使鈣積層（Caliche）、鹽鹼或白色石灰岩母質暴露於地表。 |
| `loess` | `#bfa167` | `10YR 6/5` | **風積黃土（Loess）**：第四紀冰期風力搬運堆積之均質粉砂，富含碳酸鈣，易形成垂直土崖。 |
| `purple_soil` | `#875558` | `10R–2.5YR 4/4` | **紫色土（Purplish Cambisols）**：由侏羅紀／白堊紀紫紅色砂岩與頁岩直接風化而成，保留母岩紫紅色澤。 |
| `chernozem` | `#3b352f` | `10YR 2/1` | **黑鈣土／黑土／黑棉土（Mollisols / Chernozems / Vertisols）**：溫帶草原長期草本腐殖質累積（黑土），或玄武岩風化高膨脹性黏土（印度黑棉土 Regur）。 |
| `dark_volcanic` | `#4a423d` | `7.5YR–10YR 2/2` | **火山黑褐土（Andisols / Andosols）**：火山灰、玄武岩熔岩風化形成，質地鬆軟、有機質與非晶質礦物含量高（如日本黑ボク土 Kuroboku）。 |
| `brown_forest` | `#7d6349` | `10YR 4/3` | **溫帶森林棕壤（Alfisols / Cambisols）**：溫帶闊葉與混交林區典型中度淋溶褐色土壤。 |
| `warm_brown` | `#946d49` | `7.5YR 5/4` | **暖褐／栗鈣土（Kastanozems /半乾旱草原）**：半濕潤至半乾旱過渡帶高原與草原土壤，有機質較黑土少、偏暖褐。 |
| `alluvial_silt` | `#8f8470` | `2.5Y 5/2` | **大河沖積灰褐壤（Fluvisols）**：大型河流三角洲與沖積平原之細粉砂黏土，常伴隨水耕灰化（水稻土）。 |
| `podzol_grey` | `#888a87` | `2.5Y 6/1` | **灰化土（Spodosols / Podzols）**：寒溫帶針葉林（泰加林）酸性腐殖酸強烈淋溶，表土下方呈特徵性灰白色（E 層）。 |
| `tundra` | `#6c7273` | `5Y 4/1` | **永久凍土／苔原土（Gelisols / Cryosols）**：高緯度多年凍土區，低溫排水不良造成潛育灰青／暗灰褐色。 |
| `ice` | `#b8c4cf` | — | **冰蓋／終年冰雪覆蓋**：格陵蘭內陸與南極大陸。 |

---

## 3. 15 個大國／狹長國 ADM1 土壤分布事實

### 1. 美國 (`USA`, 56 ADM1)
- **東南紅黏土帶（Red Clay / Ultisols）**：`Georgia`（著名的 Georgia Red Clay）、`Alabama`、`South Carolina`、`North Carolina`、`Mississippi`、`Oklahoma`（二疊紀紅色頁岩／砂岩形成顯著紅土）；鄰近 `Virginia`、`Tennessee`、`Arkansas`、`Texas` 偏紅褐／赭紅。
- **中西部玉米帶黑土（Corn Belt Mollisols）**：`Iowa`、`Illinois`、`Indiana`、`Minnesota`、`North Dakota`、`South Dakota`、`Nebraska`、`Kansas` 為深色肥沃草原黑土。
- **西南沙漠與西部半乾旱（Aridisols）**：`Arizona`、`Utah`、`New Mexico` 具強烈紅橘色砂岩與紅沙（科羅拉多高原／索諾拉）；`Nevada`、`Wyoming`、`Montana` 偏灰白鹼性荒漠與惡地（Badlands）。
- **其他特色州**：`Florida` 以淺色海岸石英砂為主；`Louisiana` 為密西西比河三角洲沖積灰褐壤；`Hawaii`、`Washington`、`Oregon` 火山灰黑褐土（Andisols）；`Maine`、`New Hampshire`、`Vermont`、`Michigan` 針葉林灰化土；`Alaska` 永久凍土（Gelisols）。

### 2. 加拿大 (`CAN`, 13 ADM1)
- **北方凍土**：`Nunavut`、`Northwest Territories`、`Yukon` 為北極永久凍土。
- **草原三省黑土**：`Saskatchewan`、`Manitoba`、`Alberta` 為北美大平原黑鈣土延伸帶。
- **加拿大盾地針葉林**：`Ontario`、`Quebec`、`Newfoundland and Labrador`、`New Brunswick`、`Nova Scotia` 以灰化土（Podzol）與泥炭為主。
- **特殊紅土省**：`Prince Edward Island`（愛德華王子島）因高含鐵量二疊紀紅砂岩，擁有全加拿大最知名的深紅土壤。

### 3. 中國 (`CHN`, 33 ADM1)
- **東北黑土帶（Heitu）**：`Heilongjiang Province`、`Jilin Province` 為世界主要黑土帶之一。
- **黃土高原（Loess Plateau）**：`Shaanxi Province`、`Shanxi Province`、`Gansu Province`、`Ningxia` 為全球最深厚且典型的風積黃土區，延伸影響 `Henan`、`Hebei`。
- **西北荒漠與青藏高原**：`Xinjiang`（塔克拉瑪干沙漠淺黃砂土）；`Inner Mongolia`（戈壁半荒漠）、`Qinghai`、`Tibet`（高寒荒漠灰白土）。
- **四川盆地紫色土**：`Sichuan Province`、`Chongqing Municipality` 因中生代紫紅色砂頁岩發育出獨特紫色土。
- **南方紅壤帶**：`Jiangxi`、`Hunan`、`Fujian`、`Guangdong`（FGB 名為 `Guangzhou Province`）、`Guangxi`、`Hainan`、`Yunnan`、`Hong Kong`、`Macau` 廣泛分布鮮明紅壤／磚紅壤；`Guizhou`、`Zhejiang` 為紅黃壤。
- **長江下游沖積土**：`Jiangsu`、`Shanghai`、`Anhui` 以灰褐沖積與水稻土為主。

### 4. 巴西 (`BRA`, 27 ADM1)
- **紅土與紫紅土帶（Terra Roxa / Oxisols）**：`Sao Paulo`、`Parana`、`Mato Grosso`、`Mato Grosso do Sul`、`Goias`、`Distrito Federal`、`Minas Gerais`、`Tocantins`、`Rondonia`、`Rio de Janeiro`、`Espirito Santo` 呈現極具代表性的深磚紅土（中南部玄武岩風化之 *Terra Roxa* 與中部 Cerrado 紅壤）。
- **亞馬遜流域**：`Amazonas`、`Para`、`Acre`、`Roraima`、`Amapa`、`Maranhao` 為熱帶紅黃壤（Oxisols / Ultisols）。
- **東北部半乾旱卡廷加（Caatinga）**：`Piaui`、`Ceara`、`Rio Grande do Norte`、`Paraiba`、`Pernambuco` 偏乾旱紅橘／淺沙土。
- **最南端草原**：`Rio Grande do Sul` 銜接烏拉圭與阿根廷潘帕斯草原，呈深色肥沃草原土。

### 5. 澳洲 (`AUS`, 9 ADM1)
- **內陸紅土荒漠（Red Centre / Outback）**：`Western Australia` 與 `Northern Territory` 以古老高氧化鐵深紅砂土聞名全球；`South Australia` 遍布紅橘沙漠沙（辛普森／大維多利亞沙漠）；`Queensland` 內陸多紅赭土與膨脹黏土。
- **東南溫帶區**：`New South Wales`、`ACT` 偏暖褐，`Victoria` 偏溫帶棕壤，`Tasmania` 為涼濕森林灰化土。

### 6. 印度 (`IND`, 36 ADM1)
- **塔爾沙漠**：`Rājasthān` 為典型淺黃沙漠砂土。
- **德干高原黑棉土（Black Cotton Soil / Regur / Vertisols）**：`Mahārāshtra`、`Gujarāt`、`Madhya Pradesh` 由德干暗色岩（玄武岩）風化而成，呈現深黑灰色高黏性裂隙土。
- **南印與東印紅土／磚紅壤**：`Tamil Nādu`、`Karnātaka`、`Telangāna`、`Andhra Pradesh`、`Odisha`、`Chhattīsgarh`、`Jhārkhand`、`Kerala`、`Goa`、`Meghālaya`、`Tripura` 廣泛呈現高氧化鐵紅土。
- **恒河—印度河沖積平原**：`Uttar Pradesh`、`Bihār`、`West Bengal`、`Punjab`、`Haryāna`、`Delhi`、`Assam` 為深厚灰褐沖積壤。
- **喜馬拉雅高寒區**：`Ladākh` 為高寒荒漠灰白土；`Jammu and Kashmīr`、`Himāchal Pradesh`、`Uttarākhand` 為山地森林棕壤。

### 7. 阿根廷 (`ARG`, 23 ADM1)
- **東北深紅土**：`Misiones` 以濃烈深紅磚紅壤（*Tierra Colorada*，伊瓜蘇一帶）著稱；`Corrientes` 偏紅褐。
- **潘帕斯黑土（Pampas Mollisols）**：`Buenos Aires`、`Santa Fe`、`Córdoba`、`Entre Ríos`、`La Pampa` 為南美最大黑土農業區。
- **西北安地斯乾旱紅岩**：`Jujuy`、`Salta`、`Catamarca`、`La Rioja`（FGB 名為 `La Roja`）呈現紅橘乾旱地貌；`San Juan`、`Mendoza` 偏灰白荒漠。
- **巴塔哥尼亞高原**：`Neuquén`、`Río Negro`、`Chubut`、`Santa Cruz` 為乾冷灰白礫漠與乾草原；`Tierra del Fuego` 偏亞南極凍土。

### 8. 俄羅斯 (`RUS`, 83 ADM1)
- **世界最大黑土帶（Chernozem Belt）**：橫跨歐俄南部至西西伯利亞南部，包含 `Belgorod`、`Voronezh`、`Kursk`、`Lipetsk`、`Tambov`、`Rostov`、`Krasnodar`、`Stavropol`、`Samara`、`Saratov`、`Tatarstan`、`Bashkortostan`、`Orenburg`、`Omsk`、`Novosibirsk`、`Altai Krai` 等。
- **北方針葉林灰化土（Taiga Podzol）**：`Karelia`、`Komi`、`Arkhangelsk`、`Leningrad`、`Vologda`、`Perm`、`Sverdlovsk`、`Khanty-Mansiysk`、`Tomsk`、`Irkutsk`、`Khabarovsk` 等。
- **北極永久凍土（Permafrost）**：`Sakha Republic`、`Chukotka`、`Magadan`、`Yamalo-Nenets`、`Nenets`、`Murmansk`、`Krasnoyarsk`。
- **裡海半荒漠**：`Kalmykia`、`Astrakhan` 呈淺黃半沙漠砂土。
- **遠東火山區**：`Kamchatka Krai`、`Sakhalin Oblast` 為火山灰黑褐土。

### 9. 墨西哥 (`MEX`, 32 ADM1)
- **北部沙漠**：`Sonora`、`Baja California`、`Baja California Sur`（索諾拉沙漠淺黃沙）；`Chihuahua`（奇瓦瓦紅橘沙漠）；`Coahuila`、`Nuevo Leon`、`Zacatecas`、`San Luis Potosi`（乾旱灰白石灰質荒漠）。
- **中部跨墨西哥火山帶**：`Distrito Federal`、`Mexico`、`Morelos`、`Puebla`、`Tlaxcala`、`Michoacan`、`Colima` 為肥沃火山黑褐土（Andosols）。
- **南部熱帶與猶加敦半島**：`Chiapas`、`Oaxaca`、`Veracruz`、`Guerrero` 偏紅土／赭紅土；`Yucatan`、`Quintana Roo` 為灰白石灰岩喀斯特地形。

### 10. 南非 (`ZAF`, 9 ADM1)
- `Northern Cape`（FGB 名為 `Nothern Cape`）：卡拉哈里紅橘沙漠沙。
- `Limpopo`、`Mpumalanga`、`KwaZulu-Natal`、`Gauteng`：副熱帶紅土與赭紅土。
- `Free State`、`North West`：暖褐高原草原土（Highveld）。
- `Western Cape`、`Eastern Cape`：地中海型灌叢（Fynbos）偏灰白砂質與溫帶棕壤。

### 11. 哈薩克 (`KAZ`, 16 ADM1)
- **北部黑土糧倉**：`North Kazakhstan`、`Kostanay`、`Akmola`、`Astana` 為歐亞黑土草原帶延伸。
- **中西部荒漠與裡海低地**：`Atyrau`、`Mangystau`、`Kyzylorda` 為淺黃沙漠砂土；`Karaganda`、`Aktobe`、`West Kazakhstan`、`Jambyl` 為灰白乾旱荒漠草原；`South Kazakhstan` 具風積黃土特徵。

### 12. 智利 (`CHL`, 16 ADM1，使用 `CHL::*` 展開)
- **北部阿塔卡馬沙漠**：`Arica y Parinacota`、`Tarapacá`、`Antofagasta` 為極端乾旱灰白鹽鹼荒漠 (`arid_pale`)；`Atacama`、`Coquimbo` 偏紅橘乾旱沙土 (`desert_orange`)。
- **中部地中海谷地**：`Valparaíso`、`Santiago`、`O'Higgins`、`Maule`、`Ñuble`、`Biobío` 為暖褐地中海土壤 (`warm_brown`)。
- **中南部火山湖區**：`La Araucanía`、`Los Ríos`、`Los Lagos` 分布智利極具代表性的 **Trumao 火山黑褐土 (`dark_volcanic`)**。
- **極南巴塔哥尼亞**：`Aysén` 偏寒濕灰化土 (`podzol_grey`)，`Magallanes` 為亞南極苔原凍土 (`tundra`)。

### 13. 印尼 (`IDN`, 34 ADM1，使用 `IDN::*` 展開)
- **環太平洋火山弧**：爪哇全島、峇里、蘇門答臘火山帶、北蘇拉威西、北摩鹿加為極肥沃 **火山黑褐土 (`dark_volcanic`)**。
- **古陸塊紅土帶**：加里曼丹（婆羅洲 5 省）、巴布亞（2 省）、廖內與邦加勿里洞屬於非火山古老地盾，以貧瘠高淋溶 **熱帶磚紅壤 (`red_laterite`)** 為主。
- **東努沙登加拉與蘇拉威西南部**：乾季明顯且多石灰岩母質，偏赭紅土 (`red_ochre`)。

### 14. 日本 (`JPN`, 47 ADM1，使用 `JPN::*` 展開)
- **全國火山灰土基底**：北海道、東北、關東、中部與九州廣泛覆蓋 **黑ボク土 (`dark_volcanic`)**。
- **非火山近畿／中國／四國**：大阪、京都、兵庫、奈良、和歌山、滋賀、岡山、廣島、山口與四國四縣以 **溫帶森林棕壤 (`brown_forest`)** 為主。
- **沖繩特例**：`Okinawa Prefecture` 以亞熱帶酸性紅土「國頭マージ」(`red_laterite`) 著稱。

### 15. 秘魯 (`PER`, 26 ADM1，使用 `PER::*` 展開)
- **沿海沙漠帶 (Costa)**：`Tumbes` 至 `Ica` 呈淺黃海岸沙漠砂土 (`desert_sand`)，南部 `Arequipa`、`Moquegua`、`Tacna` 與高原 `Puno` 偏灰白乾旱荒漠 (`arid_pale`)。
- **安地斯山區 (Sierra)**：中部高原各省為山地暖褐土 (`warm_brown`)。
- **亞馬遜雨林帶 (Selva)**：`Loreto`、`Ucayali`、`Madre de Dios` 呈典型熱帶紅土 (`red_laterite`)，`San Martín`、`Amazonas` 偏赭紅土 (`red_ochre`)。

---

## 4. 全球其餘指標性 ADM0 土壤事實

- **極具辨識度的紅土區**：
  - **馬達加斯加 (`MDG`)**：被稱為「紅島（Great Red Island）」，紅土沖蝕溝（Lavaka）遍布全島。
  - **東南亞紅土帶 (`KHM`, `LAO`, `THA`, `VNM`, `MYS`, `SGP`, `BRN`)**：高溫多雨形成的磚紅土，柬埔寨與泰國東北部鄉間紅土路最具代表性。
  - **非洲熱帶紅土 (`NGA`, `KEN`, `UGA`, `GHA`, `CIV`, `CMR`, `COD`, `AGO`, `TZA`)**：廣泛的赤紅鐵鋁土（Ferralsols）。
  - **加勒比海紅土 (`CUB`, `JAM`, `DOM`)**：古巴馬坦薩斯（Matanzas）深紅土、牙買加富含鋁土礦之紅土。
- **知名火山黑褐土 (`Andosols`)**：
  - **冰島 (`ISL`)**、**日本 (`JPN`)**、**印尼 (`IDN`)**、**菲律賓 (`PHL`)**、**紐西蘭 (`NZL`)**、**衣索比亞高地 (`ETH`)**、**盧安達 (`RWA`)**、**中美洲火山弧 (`CRI`, `GTM`, `SLV`, `NIC`)**、**厄瓜多 (`ECU`)**。
- **知名黑土區 (`Chernozems`)**：
  - **烏克蘭 (`UKR`)**、**摩爾多瓦 (`MDA`)**、**羅馬尼亞 (`ROU`)**、**匈牙利 (`HUN`)**、**塞爾維亞 (`SRB`)**、**保加利亞 (`BGR`)**、**烏拉圭 (`URY`)**。
- **經典沙漠與紅沙區**：
  - **撒哈拉與阿拉伯紅橘沙丘**：`SAU`（魯卜哈利）、`ARE`、`OMN`、`JOR`（瓦地倫紅沙漠）、`DZA`、`MRT`、`MLI`、`NER`、`TCD`。
  - **非洲西南紅橘沙丘**：`NAM`（納米比沙漠 Sossusvlei 紅沙丘）、`BWA`（卡拉哈里）。
  - **淺黃／灰白乾旱荒漠**：`EGY`、`LBY`、`SDN`、`IRQ`、`UZB`（克孜勒庫姆）、`TKM`（卡拉庫姆）、`PAK`、`MNG`（戈壁）、`CHL`（阿塔卡馬）、`PER`（沿海荒漠）。
- **地中海紅土 (`Terra Rossa`)**：
  - `ESP`、`PRT`、`GRC`、`HRV`、`SVN`、`MNE`、`ALB`、`CYP`、`MLT`、`LBN`、`MAR`。
- **大河三角洲沖積灰褐壤**：
  - `BGD`（恒河—布拉馬普特拉三角洲）、`NLD`（萊茵—馬斯河口低地）。

---

## 5. 簡化與資料對位備註

1. **單一主色抽象**：真實土壤在單一省／國內仍存在局部變化（例如美國加州涵蓋山谷沖積、海岸棕壤與東南沙漠；中國雲南同時有紅土與喀斯特），本資料集取各行政區內面積最廣或最具辨識度的代表土色。
2. **圖資名稱對位**：`soil-color.csv` 中部分 ADM1 名稱刻意沿用 `public/data/by-country/{CODE}/adm1.fgb` 之原始 `shapeName`（例如 `CHN::Guangzhou Province`、`CHN::Ningxia Ningxia Hui Autonomous Region`、`BRA::Rio de Jeneiro`、`BRA::Rio Granda do Norte`、`ARG::La Roja`、`ZAF::Nothern Cape`），以確保 100% 精準對位上色。
