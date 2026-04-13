# 爬虫数据源说明与扩展

## 当前实现（东方财富 + 本地 JSON）

- **热门股票**：`hotStocksCrawler.ts` 调用东方财富 `push2.eastmoney.com` 的 `api/qt/clist/get`，按成交额(f62)取前 30 只 A 股，写入 `data/hot-stocks.json`。请求失败时写入示例数据。
- **新股打新**：`iposCrawler.ts` 调用东方财富 `datacenter-web.eastmoney.com` 的 `RPTA_APP_IPOAPPLY`，拉取新股申购列表，写入 `data/ipos.json`。请求失败时写入示例数据。
- 数据仍以**本地 JSON 文件**形式存储，无数据库；后端启动时各跑一次爬虫，之后由前端/API 读 JSON。

---

## 为何曾为占位实现？

1. **MVP 范围**：首期目标是「跑通流程、有测试、前后端联调」，用示例数据即可验证业务与 UI，无需承担真实数据源的法律与稳定性风险。
2. **合规与稳定性**：直接爬取第三方网站（如东方财富、同花顺）会涉及反爬、限流、接口变动；且部分站点对非官方抓取有合规要求，需自行评估。
3. **接口已预留**：`backend/src/crawlers/hotStocksCrawler.ts` 与 `iposCrawler.ts` 的入口、写入 `data/*.json` 的流程已就绪，只需在内部把「写死示例数据」替换为「请求真实 API 或爬取并映射为现有 schema」即可接入真实数据。

## 可选开源/免费数据源（供实现时选用）

### 热门股票

| 来源 | 说明 | Node 后端是否易用 |
|------|------|------------------|
| **东方财富** | 人气榜/热门列表：`push2.eastmoney.com` 等接口，需解析字段并设置 User-Agent、控制请求频率 | ✅ 可直接用 axios/fetch 请求 |
| **新浪行情** | 实时行情：`http://hq.sinajs.cn/list=sh600519,sz000858`，需在请求头加 `Referer: https://finance.sina.com.cn` | ✅ 直接请求即可 |
| **AKShare** | Python 库，`stock_hot_rank_em()` 等，数据全但需用 Python 子进程或单独服务再被 Node 调 | ⚠️ 需多一层 |
| **TuShare / Baostock** | TuShare 部分免费、有 Pro 版；Baostock 免费但多为日线、无实时热门列表 | 视选型而定 |

### 新股打新

| 来源 | 说明 | Node 后端是否易用 |
|------|------|------------------|
| **东方财富** | 新股申购页：`data.eastmoney.com`、`datapc.eastmoney.com`，有列表与详情，需解析页面或抓其内部接口 | ✅ 抓接口或 HTML 解析 |
| **iTick 等第三方 API** | 提供 IPO/新股申购 REST API，可能收费或有限额 | ✅ 直接调用 |
| **AKShare** | Python 库有新股/IPO 相关接口 | ⚠️ 需 Python 或中转服务 |

### 实现时注意

- **请求头**：多数站点要求合理 User-Agent，新浪需 Referer，东方财富建议加浏览器常见头并控制频率（如每 1–5 分钟更新一次热门列表）。
- **字段映射**：把各数据源的字段映射到项目已有的 `HotStockItem`、`IpoItem`（见 `data-model.md` 或 `backend/src/services/` 中的类型定义），保证 API 与前端不变。
- **错误与降级**：请求失败时保留上次成功写入的 JSON，或回退到示例数据，避免前端报错。

## 建议实现顺序

1. **热门股票**：优先用新浪 `hq.sinajs.cn` 或东方财富列表接口，在 `hotStocksCrawler.ts` 里请求并写入 `data/hot-stocks.json`，保持现有 `HotStockItem` 结构。
2. **新股打新**：在 `iposCrawler.ts` 里对接东方财富新股申购接口或第三方 IPO API，写入 `data/ipos.json`，保持现有 `IpoItem` 结构。
3. **定时与手动**：继续使用现有「启动时跑一次 + 可选定时/手动刷新」策略，避免高频请求导致封禁。

以上仅为数据源与实现思路说明，具体接口 URL、参数与合规性请以各平台最新文档为准，并自行承担使用风险。
