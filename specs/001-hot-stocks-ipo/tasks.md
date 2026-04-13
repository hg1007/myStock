# Tasks: 实时热门股票与打新服务

**Input**: Design documents from `/specs/001-hot-stocks-ipo/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: 为前后端搭建基础项目结构与开发环境。

- [X] T001 创建 `backend/` 与 `frontend/` 目录结构，符合 `plan.md` 中的项目结构说明（在仓库根目录）
- [X] T002 在 `backend/package.json` 中初始化 Node.js 项目并添加基础脚本（如 `dev`、`test`）
- [X] T003 在 `frontend/package.json` 中使用 Vite + Vue3 初始化前端项目并添加基础脚本（如 `dev`、`build`、`test`）
- [X] T004 [P] 配置统一的代码规范与格式化工具（ESLint + Prettier），并在 `backend/` 与 `frontend/` 中各自添加配置文件

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 核心基础设施，完成后才能开始具体用户故事实现。  
**⚠️ CRITICAL**: 在本阶段完成前，不应开始任何用户故事开发。

- [X] T005 在 `backend/src/api/` 中搭建基础 HTTP 服务入口（如 `index.ts` 或 `server.ts`），配置路由与错误处理中间件
- [X] T006 [P] 在 `backend/src/utils/` 中实现通用配置加载、日志记录等工具模块
- [X] T007 [P] 在 `backend/data/` 目录下创建空的 `hot-stocks.json` 与 `ipos.json` 文件，并约定其数据结构与编码（UTF-8）
- [X] T008 在 `frontend/src/` 中配置 Vue Router 与基础布局（含导航框架），为热门股票页与新股打新页预留路由占位
- [X] T009 [P] 在 `frontend/src/ui-ux-pro-max/` 中搭建 UI UX Pro Max Skill 适配层的基础结构（如主题提供器、基础布局组件占位）

**Checkpoint**: 后端能启动基础 API 服务；前端能启动并路由到空白的热门股票页与新股打新页。

---

## Phase 3: User Story 1 - 查看实时热门股票列表 (Priority: P1) 🎯 MVP

**Goal**: 提供一个可以实时查看热门股票列表的页面，支持基础排序与手动刷新。  
**Independent Test**: 用户访问热门股票页面时，能看到一批实时更新的热门股票列表，并可按指定维度排序/刷新。

### Implementation for User Story 1

- [X] T010 [P] [US1] 在 `backend/src/crawlers/` 中实现热门股票爬虫模块（如 `hotStocksCrawler.ts`），将抓取结果写入 `backend/data/hot-stocks.json`
- [X] T011 [US1] 在 `backend/src/services/` 中实现热门股票服务（如 `hotStocksService.ts`），负责从 JSON 读取、排序与基础过滤逻辑
- [X] T012 [US1] 在 `backend/src/api/` 中实现 `GET /api/hot-stocks` 接口，返回按默认排序规则（如成交额）排列的热门股票列表
- [X] T013 [P] [US1] 在 `backend/tests/integration/` 中为 `GET /api/hot-stocks` 添加基础集成测试用例，验证返回结构与排序逻辑
- [X] T014 [P] [US1] 在 `frontend/src/services/` 中实现热门股票 API 封装（如 `hotStocksApi.ts`），负责请求 `/api/hot-stocks`
- [X] T015 [US1] 在 `frontend/src/components/hot-stocks/` 中实现用于展示单条热门股票信息的列表项组件（使用 `ui-ux-pro-max` 适配层提供的基础卡片/列表样式）
- [X] T016 [US1] 在 `frontend/src/pages/HotStocksPage.vue` 中实现热门股票页面：加载列表、支持至少一种排序方式（如按涨跌幅）、支持手动刷新，并通过 UI UX Pro Max Skill 的组件体系完成布局
- [X] T017 [US1] 在 `frontend/tests/unit/` 中为 `HotStocksPage` 或核心展示组件编写单元测试，验证排序与刷新行为

**Checkpoint**: 在只实现 US1 的情况下，热门股票页面已可单独对外演示与测试。

---

## Phase 4: User Story 2 - 查看即将/当前可打新的新股信息 (Priority: P1)

**Goal**: 提供新股打新列表与详情页面，展示即将/当前可申购的新股信息。  
**Independent Test**: 用户进入新股打新页面时，能看到一段时间内可申购的新股，并可查看每只新股的详细信息。

### Implementation for User Story 2

- [X] T018 [P] [US2] 在 `backend/src/crawlers/` 中实现新股打新爬虫模块（如 `iposCrawler.ts`），将抓取结果写入 `backend/data/ipos.json`
- [X] T019 [US2] 在 `backend/src/services/` 中实现新股服务（如 `iposService.ts`），负责基于 JSON 数据构建 `IpoItem` 列表并计算状态（`upcoming`/`open`/`closed`）
- [X] T020 [US2] 在 `backend/src/api/` 中实现 `GET /api/ipos` 接口，支持按状态（即将申购/当前可申购）筛选
- [X] T021 [P] [US2] 在 `backend/tests/integration/` 中为 `GET /api/ipos` 添加集成测试，验证状态计算与筛选逻辑
- [X] T022 [P] [US2] 在 `frontend/src/services/` 中实现新股 API 封装（如 `iposApi.ts`），请求 `/api/ipos`
- [X] T023 [US2] 在 `frontend/src/components/ipos/` 中实现新股列表项组件与新股详情展示组件，使用 UI UX Pro Max Skill 的列表/详情布局模式
- [X] T024 [US2] 在 `frontend/src/pages/IpoListPage.vue` 中实现新股打新页面：按状态分组展示新股列表，支持查看详情（可通过对话框或详情页）
- [X] T025 [US2] 在 `frontend/tests/unit/` 中为新股列表与详情组件添加单元测试，覆盖状态标签与关键信息展示

**Checkpoint**: 在 US1 + US2 完成后，热门股票与新股打新功能均可独立使用与验收。

---

## Phase 5: User Story 3 - 关注与提醒 (Priority: P2)

**Goal**: 支持用户关注热门股票或新股，并在打新关键时间点收到站内提醒。  
**Independent Test**: 用户可以对标的进行关注/取消关注，并在新股申购前 1 天与 1 小时在应用内收到提醒。

### Implementation for User Story 3

- [X] T026 [P] [US3] 在 `backend/src/services/` 中基于 `WatchItem` 数据模型实现关注管理服务（如 `watchService.ts`），支持增加/删除关注记录
- [X] T027 [US3] 在 `backend/src/api/` 中实现与关注相关的接口（如 `POST /api/watch`、`DELETE /api/watch/:symbol`、`GET /api/watch`）
- [X] T028 [US3] 在 `backend/src/services/` 中实现打新提醒计划计算逻辑：根据 `IpoItem.applyStartDate` 生成提前 1 天和 1 小时时间点
- [X] T029 [US3] 在后端实现一个简单的定时检查任务（可放在 `backend/src/services/` 或单独模块），周期性扫描关注记录与 `IpoItem`，将需要提醒的事件写入站内通知队列（可用内存/JSON 文件模拟）
- [X] T030 [P] [US3] 在 `frontend/src/store/` 或等价位置创建关注与通知相关的全局状态模块
- [X] T031 [P] [US3] 在 `frontend/src/components/` 中实现关注按钮组件（可复用在热门股票和新股详情中），与后端关注接口联动
- [X] T032 [US3] 在前端实现统一的站内提醒展示组件（如顶部通知条或消息中心），从后端获取待展示提醒并以 UI UX Pro Max Skill 风格呈现
- [X] T033 [US3] 在 `frontend/tests/unit/` 中为关注按钮与通知组件编写单元测试，验证交互与状态流转

**Checkpoint**: 在 US1 + US2 + US3 完成后，用户可以完整体验“查看热门股票/新股 + 关注 + 打新提醒”的闭环。

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: 跨用户故事的补充优化和质量提升。

- [x] T034 [P] 补充与更新文档：在 `specs/001-hot-stocks-ipo/quickstart.md` 与项目级 README 中说明使用方式与限制
- [x] T035 对前后端代码进行适度重构，统一命名与模块边界，删除死代码
- [x] T036 [P] 为关键接口与页面增加更多边界条件测试（如无数据、网络错误等），在 `backend/tests/` 与 `frontend/tests/` 中补充
- [x] T037 优化前端性能：检查热门列表与新股列表的渲染性能，必要时引入虚拟滚动或懒加载（仍需遵守 UI UX Pro Max Skill 设计体系）
- [x] T038 校验所有 UI 是否严格遵守项目宪法中关于 UI UX Pro Max Skill 的约束，如有偏差则创建修复任务

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: 无依赖，可立即开始。  
- **Foundational (Phase 2)**: 依赖 Setup 完成，**阻塞后续所有用户故事实现**。  
- **User Stories (Phase 3–5)**: 依赖 Foundational 完成后即可开始：  
  - US1 与 US2 均可在基础设施就绪后并行开发，但推荐先完成 US1 作为 MVP。  
  - US3 依赖 US2 已提供 `IpoItem` 等数据能力（用于提醒逻辑）。  
- **Polish (Phase 6)**: 依赖所有计划实现的用户故事完成。

### User Story Dependencies

- **User Story 1 (US1)**: 仅依赖 Phase 1–2，可独立实现与测试，是首个 MVP。  
- **User Story 2 (US2)**: 依赖 Phase 1–2，可与 US1 并行或顺序开发。  
- **User Story 3 (US3)**: 依赖 Phase 1–2 以及 US2 提供的新股数据能力。

### Parallel Opportunities

- 标记为 `[P]` 的任务可在不同文件/模块中并行完成（如 T004、T006、T007、T009、T010、T013、T014、T018、T021、T022、T026、T030、T031、T034、T036、T037）。  
- 不同用户故事（US1、US2、US3）在基础设施完成后可由不同开发者并行推进，但需要注意对共享结构的协调（例如 API 命名与 UI 适配层）。

