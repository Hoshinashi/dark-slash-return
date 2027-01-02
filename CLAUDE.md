# 裁夜

單指操作的原創摺紙動作遊戲。純靜態網頁，沒有建置步驟，也沒有使用任何套件。

| 項目 | 內容 |
| --- | --- |
| 正式名稱 | 裁夜 |
| 正式網址 | https://snipnight.hoshinashi26.workers.dev/ |
| Worker 名稱 | `snipnight`（Cloudflare 後台的名稱必須和 `wrangler.jsonc` 的 `name` 完全相同，否則會部署失敗） |
| 儲存庫 | `Hoshinashi/dark-slash-return`（名稱是早期留下的，和遊戲名稱無關） |
| 舊網址 | https://hoshinashi.github.io/dark-slash-return/ ，會自動轉到正式網址 |

## 不要做的事

- **不要更改儲存庫名稱，否則舊網址會失效。**
- 不要關閉 GitHub Pages，舊網址的自動轉址靠它運作。轉址寫在 `index.html` 最前面，只在網域是 `hoshinashi.github.io` 時生效。
- 不要更改 Worker 名稱。網址會跟著變，舊連結和玩家存在瀏覽器裡的進度都會失效。
- 不要更改存檔的鍵名 `caiye.save.v1`，也不要改既有欄位的型別。
- 儲存庫是公開的，不要寫入密碼、金鑰或個人資料。

## 更新方式

1. 改過遊戲檔案，就把 `sw.js` 的快取版本號（`caiye-v數字`）加一。新增遊戲的 JS 檔時，也要加進同一行的清單，離線才讀得到。
2. 跑自動測試，直向和橫向都要通過，做法見 `dev/README.md`。改了規則，要一起更新 `dev/tests.js`。
3. 推送到 `main`。Cloudflare 會自動部署到正式網址，不需要建置指令，部署指令是預設的 `npx wrangler deploy`。GitHub Pages 也會同時更新。
4. 打開正式網址確認。

推送後正式網址沒有更新時，先看 Cloudflare 後台 snipnight 的 Settings > Builds。如果顯示 disconnected，到 GitHub 的 Settings > Applications > Cloudflare Workers and Pages，確認 Repository access 有勾選這個儲存庫。

`wrangler.jsonc` 會公開整個儲存庫，扣掉 `.assetsignore` 列出的檔案。新增不該公開的檔案時，記得加進 `.assetsignore`。

分享預覽（`index.html` 的 `og:url`、`og:image`）要用正式網址的完整網址。更換圖片時，把網址後面的 `?v=` 數字加一。
