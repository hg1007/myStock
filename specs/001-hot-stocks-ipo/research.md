# Research & Design Decisions: 实时热门股票与打新服务

**Feature**: `001-hot-stocks-ipo`  
**Date**: 2026-03-04

## Unknowns & Decisions

### 1. 后端技术栈与框架

- **Decision**: 使用 Node.js LTS 版本（20+）作为后端运行环境，选用轻量 HTTP 框架（如 Fastify/Express），在实现时优先 Fastify（性能和插件生态较好）。  
- **Rationale**:  
  - 与“前端 Vue3、后端 Node、不使用数据库”的要求匹配；  
  - 团队容易上手，生态成熟，便于集成爬虫与简单 API。  
- **Alternatives considered**:  
  - 使用 Deno / Bun：生态与部署习惯不如 Node 稳定，暂不作为首选；  
  - 使用 Python + Flask/FastAPI：与“后端用 Node”偏离，不符合用户指定技术栈。

### 2. 数据存储方式（无数据库前提下）

- **Decision**: 以 JSON 文件形式持久化热门股票与新股打新数据，使用约定好的 schema：  
  - `data/hot-stocks.json`：数组，每项为 `HotStockItem`；  
  - `data/ipos.json`：数组，每项为 `IpoItem`。  
- **Rationale**:  
  - 满足“不使用数据库”的约束；  
  - 结构化 JSON 便于前后端共享数据模型，也便于后续迁移到数据库。  
- **Alternatives considered**:  
  - 使用内存缓存（仅进程内）：进程重启会丢数据，不利于调试和回溯；  
  - 使用 SQLite 等轻量数据库：与“不使用数据库”的要求冲突。

### 3. 爬虫更新策略与频率

- **Decision**:  
  - 初期采用**定时任务 + 手动刷新结合**：  
    - 后端通过简单的定时机制（如 `node-cron`）每 X 分钟刷新一次 JSON；  
    - 提供管理/API 入口触发手动刷新（方便调试与运营干预）。  
  - 具体刷新间隔根据目标市场特性设置默认值（如 1 分钟/5 分钟），可在配置文件中调整。  
- **Rationale**:  
  - 控制对目标站点的请求频率，降低被风控/封禁风险；  
  - 确保热门列表与新股信息相对实时，但又不至于过于频繁。  
- **Alternatives considered**:  
  - 每次用户请求都实时爬：易造成目标站压力过大且响应不稳定；  
  - 仅手动刷新：运维成本高，易出现数据长期不更新的问题。

### 4. UI 风格与 UI UX Pro Max Skill 的关系

- **Decision**:  
  - 所有页面与组件均以 **UI UX Pro Max Skill** 提供的组件、色板、排版、间距为基础；  
  - “酷炫”效果通过：动画、渐变背景、卡片组合等方式实现，但这些效果必须在 UI UX Pro Max Skill 的设计语言之内（例如使用其推荐的动效曲线、色板扩展等），不另起一套设计系统。  
- **Rationale**:  
  - 遵守项目宪法对 UI/UX 统一性的强约束；  
  - 兼顾用户希望的“酷炫”观感与长期可维护性。  
- **Alternatives considered**:  
  - 直接引入其他 UI 库或自行设计一整套“炫酷”样式：与宪法冲突、增加维护负担，已拒绝。

### 5. 提醒机制实现方式

- **Decision**:  
  - 仅使用**应用内站内提醒**，在新股申购开始前 **1 天** 和 **1 小时** 这两个时间点各触发一次提示；  
  - 后端根据新股信息中的申购时间计算提醒触发点，前端提供统一的通知展示组件（基于 UI UX Pro Max Skill）。  
- **Rationale**:  
  - 规避推送/短信等外部渠道的权限、合规与接入复杂度；  
  - 对当前项目体量而言足够满足“防止错过机会”的主要需求。  
- **Alternatives considered**:  
  - 推送/短信：需要额外接入通道和权限管理，超出当前迭代范围，留待后续特性扩展。

## Summary

研究结论表明：在“不使用数据库、前端 Vue3、后端 Node、UI 统一使用 UI UX Pro Max Skill”的前提下，采用“Node + JSON 文件 + 定时/手动爬虫 + Vue3 SPA”的方案可以满足现有业务与性能目标，并为未来演进（引入数据库、增加推送渠道、扩展 UI 能力）保留空间。

