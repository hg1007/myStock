# myStock Backend API 文档

myStock 后端基于 Fastify + TypeScript，提供行情、抓取、IPO、自选分组、通知等接口。

## 启动

```bash
cd backend
npm i
npm run dev
```

- 默认端口：`3000`（可用 `PORT` 覆盖）
- 健康检查：`GET /health`

## 数据落盘

抓取结果会写入 `backend/data/`：

- `market-overview.json`：市场快照
- `hot-stocks*.json` / `hot-stocks-meta*.json`：热门股票
- `ipos.json`：IPO
- `watch-*.json` / `notifications.json`：自选与通知

## 接口总览

- `GET /health`
- `GET /api/hot-stocks`
- `GET /api/hot-stocks/meta`
- `GET /api/stocks/:symbol/detail`
- `GET /api/stocks/:symbol/history`
- `GET /api/ipos`
- `GET /api/ipos/calendar`
- `GET /api/watch`
- `POST /api/watch`
- `PATCH /api/watch/group`
- `DELETE /api/watch`
- `GET /api/watch/groups`
- `POST /api/watch/groups`
- `GET /api/notifications`
- `GET /api/market-overview`
- `GET /api/market-overview/breadth`
- `POST /api/crawlers/run`
- `POST /api/crawlers/run/hot-stocks`
- `POST /api/crawlers/run/ipos`
- `POST /api/crawlers/run/market-overview`
- `GET /api/crawlers/health`

## 抓取接口说明

### `POST /api/crawlers/run`

一键抓取基础数据，包含：

- 热门股票
- IPO
- 市场快照（market overview）

请求体（可选）：

```json
{ "hotStocksMode": "hs300 | csi500 | hot" }
```

### `POST /api/crawlers/run/hot-stocks`

仅抓取热门股票。

### `POST /api/crawlers/run/ipos`

仅抓取 IPO。

### `POST /api/crawlers/run/market-overview`

仅抓取市场快照并更新 `market-overview.json`。

## 常见排查

### `GET /api/market-overview` 返回 `no snapshot`

1. 先调用 `POST /api/crawlers/run/market-overview` 生成 `backend/data/market-overview.json`
2. 确认后端启动目录在 `backend/`（避免 `process.cwd()` 指向错误导致读写路径偏移）
