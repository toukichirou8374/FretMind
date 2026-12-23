# FretMind 🎸🎹 — 爵士音感 × 指板訓練

**不用碰樂器也能練。** 在通勤路上用手機訓練音感、認識指板、採譜、和弦與爵士即興，下次拿起吉他或坐到鋼琴前，你會發現自己進步了。

- 純前端網頁 App：**免安裝、免登入、免伺服器、免 VPN**，打開網址就能用
- 支援 **吉他指板** 與 **鋼琴鍵盤** 兩種模式（右上角切換）
- 可「加入主畫面」當 App 使用，**離線也能練**（PWA）
- 所有聲音（吉他、鋼琴、電鋼琴、貝斯、鼓）都由瀏覽器即時合成，不需要下載音檔
- 練習紀錄只存在你的瀏覽器（localStorage），可匯出備份
- 中文 / English / 日本語 介面（依手機語言自動切換）

> English summary: FretMind is a free, offline-capable web app for jazz ear training, fretboard knowledge, chord recognition and improvisation practice – on a virtual guitar fretboard or piano keyboard. No install, no account, no server.

## 功能

| 分類 | 模式 | 內容 |
|---|---|---|
| 🎧 音感・採譜 | **樂句模仿** | 播放一段爵士樂句（Lv1–5：從 3 個音到含趨近音、包圍音的 ii–V 線條），在指板上依序彈出。可選「答完顯示譜面」或「先看譜」視奏 |
| | **導航樂句** | 聽完樂句後，指板一個一個亮出下一個音的位置（同一把位的形狀），跟著點，熟悉樂句在指板上的形狀 |
| | **扒譜（匯入音檔）** | 匯入自己的錄音（只在裝置內處理、不上傳），放慢不變調、A–B 反覆、猜單音旋律的音高，在指板上記下自己扒到的音 |
| | **音程聽辨** | 第一個音標在指板上，聽第二個音並直接彈出來（上行/下行/和聲音程） |
| | **調性級數聽辨** | 先聽 I–IV–V–I 終止式，再判斷音是第幾級 —— 採譜最核心的能力 |
| 🎹 和弦 | **和弦構成** | 看和弦名（或只聽聲音、給根音），在指板上點出所有和弦音；完成後顯示一個常用按法 |
| | **和弦接法（聲部進行）** | 從現在的按法找出移動最少的下一個按法（導音 3/7、shell、四音），說明每個聲部怎麼走 |
| | **即時和弦判斷** | 樂團伴奏播放中，在每個小節內選出正在響的和弦（羅馬數字/和弦名） |
| | **聽後採和弦** | 聽完 4 或 8 小節，再把每個和弦填回去，最後可「聽答案」對照指板 |
| 🗺️ 指板・讀譜 | **指板認音** | 限時：說出標記位置的音名，或在每條弦上找出指定的音 |
| | **讀譜練習** | 看五線譜（吉他為高八度記譜），彈出正確音高 |
| 🎷 即興 | **輔助即興** | 播放 backing track（swing / bossa，11 種常見進行），指板即時顯示根音、3/7 導音、和弦音、音階音，並可預告下一個和弦 |
| | **自由即興** | 沒有提示，只有伴奏和你的耳朵 |
| | **錄音即興（真樂器）** | 用手機麥克風或導線接真的吉他/鋼琴，跟樂團一起錄音、回放、存檔並評分 |
| | **AI 對答（交換四小節）** | 你彈 2 或 4 小節，AI（Google Magenta Improv RNN，在瀏覽器內執行、不連任何 API）聽完順著和弦回答，像跟樂手輪流 solo |
| | **曲目練習（跟老師輪流）** | 真正的曲子（When the Saints、Bill Bailey、Sweet Georgia Brown、Honeysuckle Rose，以及爵士版聖誕曲 Jingle Bells、Deck the Halls、Joy to the World）。曲子不停，每 8 小節和老師交換伴奏／主旋律／即興，一圈輪不完就在下一遍接著輪；最後一遍由你彈主旋律收尾。伴奏可選「只練節奏」或「彈 shell voicing」 |
| | **樂句內化（經典語彙）** | 16 句經典樂句（ii–V、包圍音、bebop 音階、小調、藍調、收尾），四關：跟著導航→憑記憶→換調→跟樂團；1/3/7/21 天間隔複習；即興時用出來會被認出 |
| | **Call & Response** | 樂團不停，電腦彈 2 小節、你在下 2 小節在拍子上模仿，評音高與節奏 |

### 🎤 真樂器輸入

按右上角 🎤，所有模式都可以用真的吉他或鋼琴回答（瀏覽器內偵測音高，不上傳任何聲音）。原聲樂器直接用手機麥克風；電吉他需要手機用的音訊介面／導線轉接器。請戴耳機。

### 即興評分

即興結束後會分析你的演奏並給出 S/A/B/C/D 評等與具體建議：

- **和聲契合**：和弦音 / 延伸音 / 外音比例（有解決的外音不扣太多）
- **強拍目標音**：第 1、3 拍是否落在和弦音（特別是 3、7 度）
- **換和弦銜接**：換和弦時是否以級進進入新和弦的導音
- **樂句與留白**：樂句數量、留白比例
- **旋律線條**：音域、級進比例、重複音、方向變化
- **節奏變化**：音長種類、反拍起音比例

還有演奏時間軸、外音最多的和弦，以及「回放我的演奏」（跟伴奏一起聽自己彈的東西）。

### 其他

- 首頁「今日練習」：每天輪替 4 項、約 10–15 分鐘，會把你正確率最低的模式排進來
- 練習紀錄、連續天數、近 28 天熱度圖
- 設定：吉他把位範圍（例如只練 5–9 格）、左手指板、C D E / Do Re Mi、顯示全部音名（初學輔助）、固定練習調
- 電腦上切到鋼琴模式後可用鍵盤 `A W S E D F T G Y H U J K` 彈奏（`Z`/`X` 換八度）

## 使用

直接開啟 GitHub Pages 網址即可（見本 repo 右側 About 的連結）。

**iPhone 小提醒**：請關閉靜音開關才聽得到聲音；建議戴耳機、手機橫放。

## 本機執行 / 開發

不需要任何套件，只要 Node.js（用來開一個靜態伺服器；ES modules 不能用 `file://` 開）：

```bash
node tools/serve.mjs        # http://127.0.0.1:8123/
```

或任何靜態伺服器（`python -m http.server` 等）。

### 架構

```
index.html, css/style.css
js/theory.js       音名、和弦、音階、和弦進行、voicing
js/audio.js        Web Audio 合成器（Karplus-Strong 吉他/貝斯、鋼琴、FM 電鋼琴、鼓）與排程器
js/backing.js      伴奏產生器（walking bass、comping、swing/bossa 鼓組）
js/instrument.js   SVG 指板與鍵盤、提示標記、吉他 voicing 搜尋
js/notation.js     五線譜繪製
js/phrases.js      樂句產生器
js/scoring.js      即興分析與評分
js/modes/*.js      各練習模式
sw.js              離線快取
```

### 發布到 GitHub Pages

Settings → Pages → Source 選 `Deploy from a branch`，Branch 選 `main` / `(root)`。更新檔案後記得把 `sw.js` 裡的 `CACHE` 版本號加一，使用者才會拿到新版。

## 授權
- 曲目：只收錄已進入公有領域的曲子。旋律採自 abcnotation.com 上的 ABC 譜（Lester Bailey 收藏、Colin Hume、ian-hayden/abc-music-files），When the Saints 的和弦為本專案補上
- AI 對答：Google Magenta Improv RNN 模型、Magenta.js、TensorFlow.js（Apache License 2.0），見 `vendor/magenta/NOTICE.md`

程式碼：MIT License。歡迎 fork、改進、送 PR。

音源（`samples/`）：吉他、貝斯為 Karoryfer Samples（經 tonejs-instruments 整理），鋼琴為 Alexander Holm 的 Salamander Grand Piano，皆為 CC BY 3.0，詳見 [samples/CREDITS.md](samples/CREDITS.md)。
