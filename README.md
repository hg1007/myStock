# myStock

实时热门股票与新股打新示例应用：提供热门股票列表、新股打新信息、关注与站内打新提醒（提前 1 天 / 1 小时）。

## 技术栈

- **后端**：Node.js + Fastify，数据存于本地 JSON 文件（无数据库）；爬虫从东方财富接口拉取热门股与新股数据并写入 `data/*.json`
- **前端**：Vue 3 + Vite + Pinia + Vue Router，UI 遵循项目宪法约定的 UI UX Pro Max Skill 设计体系

## 快速开始

1. **后端**：`cd backend && npm install && npm run dev`（默认端口 3000）
2. **前端**：`cd frontend && npm install && npm run dev`（默认端口 5173）
3. 浏览器访问前端地址，使用「热门股票」「新股打新」与导航栏「站内提醒」

详细说明、API 与使用限制见：[specs/001-hot-stocks-ipo/quickstart.md](specs/001-hot-stocks-ipo/quickstart.md)

## 项目结构

```
backend/          # Node 服务、爬虫、API、data/*.json
frontend/         # Vue 3 SPA（页面、组件、store、ui-ux-pro-max 适配层）
specs/             # SpecKit 规格与任务（001-hot-stocks-ipo）
.specify/          # SpecKit 配置与宪法
```

## 测试

- 后端：`cd backend && npm run test -- --run`
- 前端：`cd frontend && npm run test`

## UI 规范与接入配置

- 所有页面与列表均使用 **UI UX Pro Max Skill** 设计体系（宪法约定）：`UiProLayout`、`UiProCard` 等组件见 `frontend/src/ui-ux-pro-max/`，禁止自创一套视觉体系；如有偏差需按宪法创建修复任务。
- **UI UX Pro Max 接入配置说明**（组件用法、扩展方式、与宪法的对应关系）：[frontend/src/ui-ux-pro-max/README.md](frontend/src/ui-ux-pro-max/README.md)。

## 说明

- 热门股票与新股数据由爬虫从东方财富接口拉取并写入本地 JSON；请求失败时自动回退为示例数据。数据源说明与扩展见：[specs/001-hot-stocks-ipo/crawler-data-sources.md](specs/001-hot-stocks-ipo/crawler-data-sources.md)。
- 关注与提醒为单用户、单实例设计；持久化仅使用 JSON 文件，适合本地或小规模使用。
