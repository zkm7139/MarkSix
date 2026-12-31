# 新澳门六合彩

新澳门六合彩历史数据、生肖预测和复盘工具，包含零第三方依赖的 Python/SQLite 本地版，以及 `web/` 下的 Next.js/Postgres 看板。

## 数据来源与许可

默认优先读取每日更新的开源 CSV：

- GitHub：[`ashin005/chinese-lottery-open-data/data/xinao-history.csv`](https://github.com/ashin005/chinese-lottery-open-data/blob/main/data/xinao-history.csv)
- GitHub Raw：`https://raw.githubusercontent.com/ashin005/chinese-lottery-open-data/main/data/xinao-history.csv`

GitHub CSV 拉取失败时，依次尝试 `369777.cc/api/history-macau.json`、`1234kj.com/api/opencode/2033?type=all`，然后再尝试两个站点的最新一期接口。离线时也可放置 `xinao-history.csv`，或通过环境变量配置本地路径/CSV URL。

数据集授权为 **CC BY 4.0**。展示或再分发时注明数据集来源 [`ashin005/chinese-lottery-open-data`](https://github.com/ashin005/chinese-lottery-open-data) 及其上游标注 **新澳AI智算 1386668.com**。本项目的统计结果仅作数据分析，不代表开奖概率或收益保证。

期号统一保存为 7 位纯数字，例如 `2026364`。2026 马年生肖映射中，马对应 `01、13、25、37、49`。

## Python 本地版

需要 Python 3.10+，无需安装额外依赖。将 `xinao-history.csv` 放在项目根目录，或通过环境变量配置本地文件/远程 CSV：

```bash
export XINAO_HISTORY_CSV_PATH="./xinao-history.csv"
# 可选：直接指定可下载的全量 CSV URL
export XINAO_HISTORY_CSV_URL="https://raw.githubusercontent.com/ashin005/chinese-lottery-open-data/main/data/xinao-history.csv"

# 从 GitHub CSV 初始化（API 回退），生成下一期策略
python3 marksix_local.py bootstrap --source xinao

# 在线同步新澳 API，复盘最新已开奖期并生成预测
python3 marksix_local.py sync --source xinao

# 运行历史回测，或查看预测/复盘摘要
python3 marksix_local.py backtest --rebuild
python3 marksix_local.py show
python3 marksix_local.py review --issue 2026364
```

本地看板：

```bash
python3 web_app.py --host 127.0.0.1 --port 8080
```

访问 `http://127.0.0.1:8080/` 查看预测，访问 `/review` 查看复盘。

## 默认主策略

加减频率生肖策略取最新一期 6 个正码，两两计算和与差；和大于 50 时减 50，生肖按目标期映射统计频次。刚开出的特码生肖降 1 分；近 10 期平码出现超过 5 次的生肖，每多出现一次降 0.15 分。选择时仅保留一个最高频生肖，并从中高频及中位频率分散补足，输出 **主攻三肖、次选三肖、六肖**。原有热号、冷号、动量、综合、集成及规律挖掘策略和复盘仍保留。

另有“生肖 + 号码综合”结果：将生肖策略的主攻生肖记为 1、次选生肖记为 0.5，未入选生肖记为 0；再与组合、热号、冷号、近期动量、规律挖掘五种号码策略各自的归一化名次分等权融合。该结果和原有策略并列展示、单独复盘；集成投票策略仍独立保留。融合分仅用于候选排序，不是中奖概率。

Next.js 看板也保留原策略，并提供独立的“生肖 + 号码综合”候选：加减频率生肖信号与生肖号码、热门号码、冷门号码三路名次等权合并。

## Next.js 看板

`web/` 提供 Next.js 本地/云端看板和 Postgres 持久化。安装、数据库初始化、CSV 导入、API 和 Vercel 部署细节见 [`web/README.md`](web/README.md)。
