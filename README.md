# login-page

登入、註冊、忘記密碼的動畫頁面，純 HTML、CSS、JS，不需要建置。

Yu-Chong 標誌和頁面會跟隨系統的深淺色設定自動切換。

線上預覽：https://liao-yu-chong.github.io/login-page/

推送到 `main` 後，GitHub Actions 會自動部署（`.github/workflows/pages.yml`）。

## 怎麼開

圖示用的是 ES module，所以要透過本機伺服器開，直接雙擊 `index.html` 不會動：

```powershell
npx --yes serve -l 5173 .
```

打開 [登入頁](http://localhost:5173/)。若要在相同版面下比較調整前的玻璃材質，可開啟 [原版](http://localhost:5173/?classic)。

## 檔案

```
index.html              頁面結構，與玻璃折射用的 SVG 濾鏡
css/
  favicon.svg           Yu-Chong 網站圖示
  tokens.css            所有顏色、字體、間距、圓角、陰影、玻璃與光暈（60:30:10 配色寫在這裡）
  base.css              共用基礎：重設、焦點樣式、減少動態效果
  auth.css              版面、液體分隔、液態玻璃表單、光暈邊框、點擊漣漪
js/
  auth.js               區塊交換、驗證、送出、語言遮罩、光暈、漣漪與按鈕的方向填色及回彈
  glass.js              依原有的橘色與灰色光源模擬表單邊緣折射和反光，無 WebGL 2 時使用 CSS
  cursor-trail.js       28 點漸細拖尾、懸停放大及按壓回彈。輸入欄、觸控與減少動態效果時使用原生游標
  i18n.js               繁中與英文文案
  icons.js              PulsoIcon 圖示
vendor/
  pulsoicon-core/       PulsoIcon core（ISC），只帶用到的 14 個圖示
  motion/               Motion（MIT），圖示動畫用
  motion-shim.js        把 Motion 接成 ES module，給 import map 用
.github/workflows/
  pages.yml             推送到 main 時部署到 GitHub Pages
.claude/launch.json     本機預覽伺服器設定
```

授權檔在 `vendor/` 各自的資料夾裡。

## 還沒接上的地方

- 兩個表單的 `data-endpoint` 是空的：填上 API 網址後就會真的送出，在那之前只跑動畫，並顯示「沒有送出任何資料」。
- Google、Apple、GitHub 按鈕還沒接 OAuth。
- 服務條款與隱私權政策需要網址。
