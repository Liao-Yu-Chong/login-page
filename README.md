# login-page

登入、註冊、忘記密碼的動畫頁面，純 HTML、CSS、JS，不需要建置。

線上預覽：https://liao-yu-chong.github.io/login-page/

推送到 `main` 後，GitHub Actions 會自動部署（`.github/workflows/pages.yml`）。

## 怎麼開

圖示用的是 ES module，所以要透過本機伺服器開，直接雙擊 `index.html` 不會動：

```powershell
npx --yes serve -l 5173 .
```

然後打開 http://localhost:5173 。

## 檔案

- `index.html`：頁面結構
- `css/tokens.css`：所有顏色、字體、間距、圓角、陰影（設計規則都寫在這裡）
- `css/base.css`、`css/auth.css`：樣式與動畫
- `js/auth.js`：切換、驗證、送出、語言
- `js/i18n.js`：繁中與英文文案
- `js/icons.js`：PulsoIcon 圖示
- `vendor/`：PulsoIcon core（ISC）與 Motion（MIT），授權檔在各自資料夾

## 還沒接上的地方

- 兩個表單的 `data-endpoint` 是空的：填上 API 網址後就會真的送出，在那之前只跑動畫，並顯示「沒有送出任何資料」。
- Google、Apple、GitHub 按鈕還沒接 OAuth。
- 產品名稱是虛線框的佔位文字（`data-fill="wordmark"`），文案也還沒有產品自己的說法。
- 服務條款與隱私權政策需要網址。
