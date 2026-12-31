# 新澳门六合彩 Web 看板

Next.js 本地/云端看板，提供新澳数据导入、生肖优先预测、历史记录和复盘。数据集来自 [`ashin005/chinese-lottery-open-data`](https://github.com/ashin005/chinese-lottery-open-data)，授权为 **CC BY 4.0**；再分发请同时注明该数据集及其上游标注来源「新澳AI智算 1386668.com」。

## 一键部署到 Vercel

将更改推送到可授权给 Vercel 的 GitHub 仓库后，点击：

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2F8280998%2FMarkSix&root-directory=web)

如果部署按钮无法访问源仓库，请先 Fork 到自己的 GitHub 账号，再在 Vercel 导入该 Fork，并将 **Root Directory** 设为 `web`。

1. 在 Vercel 为项目添加一个 Postgres 数据库（推荐 Neon），将连接串设置为 `DATABASE_URL`。必须在首次部署构建前配置，否则 Prisma schema 同步会失败。
2. 在项目 **Settings → Environment Variables** 添加：

   | 变量 | 值 |
   | --- | --- |
   | `DATABASE_URL` | Vercel/Neon 提供的 PostgreSQL 连接串 |
   | `CRON_SECRET` | 至少 32 字符的随机秘密；Cron 同步路由要求该变量 |
   | `RESULT_PROVIDER` | `xinao` |
   | `XINAO_HISTORY_CSV_PATH` | `./xinao-history.csv`（可选，本地 CSV 回退） |
   | `XINAO_HISTORY_CSV_URL` | 留空使用 GitHub CSV；需要时可指定另一个 CSV URL |

   `XINAO_LATEST_API_URL`、`XINAO_HISTORY_API_URL` 通常留空，程序会自动使用代码内置的公开 API 回退列表。设置后它们会优先于内置 API 尝试。

3. Build and Development Settings：
   - Framework Preset：`Next.js`
   - Root Directory：`web`
   - Install Command：`npm install`
   - Build Command：`npm run vercel-build`
   - Output Directory：保持 Vercel 默认值
   - Node.js：20.x
4. 部署成功后，Vercel 的 `vercel.json` Cron 会每天 UTC 14:00 更新数据和预测。Hobby 套餐支持的每日 Cron 频率符合此配置。
5. 首次部署后，手动初始化历史数据库（把 URL 和密钥替换为项目实际值）：

   ```bash
   curl --fail-with-body \
     -H "Authorization: Bearer $CRON_SECRET" \
     "https://<your-project>.vercel.app/api/jobs/sync-latest"
   ```

   确认响应中 `ok: true` 后打开项目域名；首页显示最新一期、近期记录和主攻/次选生肖，`/history` 展示完整历史，`/review` 展示复盘。网页可公开访问，只有同步接口需要 `CRON_SECRET`。

## 数据导入与更新

首选 GitHub 每日更新的全量 CSV：

- [`data/xinao-history.csv`](https://github.com/ashin005/chinese-lottery-open-data/blob/main/data/xinao-history.csv)
- Raw CSV：`https://raw.githubusercontent.com/ashin005/chinese-lottery-open-data/main/data/xinao-history.csv`

GitHub CSV 拉取失败时，按顺序回退到 `https://369777.cc/api/history-macau.json`、`https://1234kj.com/api/opencode/2033?type=all`、`https://369777.cc/api/latest.json`、`https://1234kj.com/api/opencode/2033?type=new`。同时支持本地 `xinao-history.csv` 和手动配置的 CSV URL。CSV 内旧式 `26/364` 期号会规范化为 `2026364`。

历史和预测查询只显示带 `xinao_` 数据源标记的记录；已有非新澳开奖记录不会被删除或混入新看板。

```bash
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run bootstrap:history
npm run dev
```

支持的环境变量：

```env
DATABASE_URL="postgresql://..."
CRON_SECRET="replace-with-a-long-random-string"
RESULT_PROVIDER="xinao"
XINAO_HISTORY_CSV_PATH="./xinao-history.csv"
XINAO_HISTORY_CSV_URL=""
XINAO_LATEST_API_URL=""
XINAO_HISTORY_API_URL=""
```

`XINAO_HISTORY_CSV_URL` 可覆盖 GitHub CSV 地址；`XINAO_LATEST_API_URL` 与 `XINAO_HISTORY_API_URL` 可在默认公开 API 之前插入自定义回退地址。数据获取顺序是：GitHub 全量 CSV → 本地/配置 CSV → 369777 与 1234kj 公开 API。`RESULT_PROVIDER=csv` 可用于离线读取本地全量文件。所有来源都不可用且没有有效本地 CSV 时，同步会返回明确错误，不会回退到其他地区的开奖记录。

## 策略与复盘

默认主策略“加减频率生肖主策略”：取最新一期 6 个正码，两两相加/相减，和值超过 50 减 50，统计结果对应的生肖。2026 马年映射中马为 `01、13、25、37、49`。策略对刚开特码生肖降 1 分；近 10 期平码出现超过 5 次的生肖，每多出现一次降 0.15 分。选肖时只保留一个最高频生肖，再结合中高频和中位频率分散成主攻 3 肖、次选 3 肖和六肖。

原有生肖、热门、冷门和综合特别号策略继续保留。候选号码仍保存在数据库中，用于开奖复盘；生肖主策略的生肖分组也会保存并在看板显示。

- `GET /api/jobs/sync-latest`：同步数据、复盘最新已开奖期并生成下一期策略。支持 `Authorization: Bearer <CRON_SECRET>` 或 `x-cron-secret: <CRON_SECRET>`。
- `POST /api/predictions/generate`：手动生成预测；期号格式为 7 位纯数字，例如 `{"issueNo":"2026364"}`。

开奖/预测仅用于历史统计和研究，不代表真实概率或中奖保证。
