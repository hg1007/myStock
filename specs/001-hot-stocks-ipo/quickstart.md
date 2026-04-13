# Quickstart: 实时热门股票与打新服务

## 1. 启动后端（Node.js）

1. 安装依赖：

```bash
cd backend
npm install
```

2. 启动开发服务（含 API、爬虫与提醒任务）：

```bash
npm run dev
```

后端将：

- 暴露 REST API：
  - `GET /api/hot-stocks?sortBy=turnover|changePercent|volume`：热门股票列表
  - `GET /api/ipos?status=upcoming|open|closed`：新股打新列表（可选按状态筛选）
  - `GET /api/watch`：当前用户关注列表
  - `POST /api/watch`：添加关注（body: `{ targetSymbol, targetType, enableIpoRemind? }`）
  - `DELETE /api/watch?symbol=xxx&targetType=stock|ipo`：取消关注
  - `GET /api/notifications`：站内提醒列表
- 数据由**手动触发**：在应用导航栏点击「拉取数据」后，后端从东方财富接口拉取并写入 `data/hot-stocks.json`、`data/ipos.json`（失败时回退为示例数据）；首次使用需先点击「拉取数据」再查看列表
- 每 60 秒执行一次打新提醒检查，对已关注且到点的 IPO 写入 `data/notifications.json`

## 2. 启动前端（Vue 3）

1. 安装依赖：

```bash
cd frontend
npm install
```

2. 可选：配置后端地址（默认 `http://localhost:3000`）。在 `frontend/.env` 中创建：

```bash
VITE_API_URL=http://localhost:3000
```

3. 启动开发服务器：

```bash
npm run dev
```

前端将提供：

- **热门股票**：列表、按成交额/涨跌幅/成交量排序、手动刷新、关注按钮
- **新股打新**：按「即将申购 / 申购中 / 已结束」分组、详情弹层、关注与打新提醒
- **站内提醒**：导航栏「站内提醒」查看打新 1 天/1 小时提醒

UI 通过 `frontend/src/ui-ux-pro-max/` 适配层遵循 **UI UX Pro Max Skill** 设计体系。

## 3. 使用限制与说明

- **数据来源**：热门股与新股由 `backend/src/crawlers/` 从东方财富接口拉取并写入本地 JSON；请求失败时自动使用示例数据。替换或扩展数据源可修改对应爬虫文件。
- **用户与多端**：无登录体系，后端使用固定默认用户；关注与提醒均为单用户、单实例。
- **持久化**：全部数据存于 `backend/data/*.json`，无数据库；重启不丢失，但不适合高并发或多实例部署。
- **提醒触发**：打新提醒仅在「申购开始前 1 天」「申购开始前 1 小时」各触发一次，且依赖后端每 60 秒的检查任务。

## 4. 测试

```bash
# 后端
cd backend && npm run test -- --run

# 前端
cd frontend && npm run test
```
