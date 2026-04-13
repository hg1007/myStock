# Data Model: 实时热门股票与打新服务

**Feature**: `001-hot-stocks-ipo`  
**Date**: 2026-03-04

## Entities

### 1. HotStockItem（热门股票记录）

- **Description**: 表示某一时间点上的热门股票信息，用于热门列表展示与排序。  
- **Fields**:
  - `symbol` (string): 股票代码（如 "600519"）。  
  - `name` (string): 股票名称。  
  - `market` (string): 市场/板块标识（如 "SH", "SZ", "HK"）。  
  - `price` (number): 当前价格。  
  - `changePercent` (number): 当日涨跌幅（百分比，例如 3.25 表示 +3.25%）。  
  - `turnover` (number): 成交额（单位约定，例如以元或万元，需在前端注明）。  
  - `volume` (number): 成交量（股数或手数）。  
  - `rankMetric` (number): 用于排序的综合指标（例如成交额或自定义得分）。  
  - `timestamp` (string, ISO8601): 数据抓取/生成时间。  
- **Identity & Uniqueness**:
  - 逻辑主键：`symbol` + `timestamp`（同一时间点同一股票记录唯一）。  
- **State & Lifecycle**:
  - 仅代表某次快照，不涉及状态机；新快照会以追加方式写入或覆盖最新文件中的对应条目（视具体实现策略而定）。

### 2. IpoItem（新股发行记录）

- **Description**: 表示一只新股的发行与申购信息，用于新股列表与详情展示。  
- **Fields**:
  - `symbol` (string): 新股代码。  
  - `name` (string): 新股名称。  
  - `market` (string): 上市市场/板块。  
  - `industry` (string): 所属行业（如有）。  
  - `applyStartDate` (string, ISO8601 date): 申购开始日期时间。  
  - `applyEndDate` (string, ISO8601 date): 申购结束日期时间。  
  - `issuePrice` (number | null): 发行价格（若为价格区间，则可为空并由下字段补充）。  
  - `issuePriceRange` ({ min: number; max: number } | null): 若有价格区间时的最小/最大值。  
  - `peRatio` (number | null): 发行市盈率。  
  - `issueSize` (number | null): 发行规模（股数或金额）。  
  - `status` (string): 当前状态，约定枚举：`"upcoming"`（即将申购）、`"open"`（当前可申购）、`"closed"`（已结束）。  
  - `applyCode` (string | null): 申购代码/申购简称（如目标市场有区分时）。  
  - `source` (string): 数据来源标识（便于追踪和问题排查）。  
- **Identity & Uniqueness**:
  - 逻辑主键：`symbol`（同一新股在整个打新周期内唯一）。  
- **State & Lifecycle**:
  - 状态随时间和市场情况变更：`upcoming` → `open` → `closed`，特殊情况下可能直接从 `upcoming` 跳到 `closed`（如发行中止）。

### 3. WatchItem（用户关注记录）

- **Description**: 关联用户与其关注的标的（热门股票或新股），用于“我的关注”列表与提醒逻辑。  
- **Fields**:
  - `userId` (string): 用户唯一标识（具体类型视登录体系而定，当前可用简单字符串占位）。  
  - `targetSymbol` (string): 被关注标的代码。  
  - `targetType` (string): `"stock"` 或 `"ipo"`。  
  - `createdAt` (string, ISO8601): 关注创建时间。  
  - `enableIpoRemind` (boolean | null): 是否对该新股开启打新提醒（仅当 `targetType === "ipo"` 有意义）。  
  - `enablePriceAlert` (boolean | null): 是否对该股票开启价格/涨跌幅提醒（为后续扩展预留）。  
- **Identity & Uniqueness**:
  - 逻辑主键：`userId` + `targetSymbol` + `targetType`（防止重复关注同一标的）。  
- **State & Lifecycle**:
  - 用户可添加/取消关注；取消关注可物理删除记录或打标记（视持久化策略而定）。  

## Relationships

- 一个 `WatchItem` 关联 **一个** `HotStockItem` 或 `IpoItem`（通过 `targetSymbol` + `targetType`）；  
- 热门股票与新股数据源自不同的 JSON 文件，但在前端与提醒逻辑中会被统一聚合处理。  

## Validation Rules (from spec)

- `IpoItem.status` 的推导需与 `applyStartDate`/`applyEndDate` 以及当前时间一致：  
  - 当前时间 < `applyStartDate` → `"upcoming"`；  
  - `applyStartDate` ≤ 当前时间 ≤ `applyEndDate` → `"open"`；  
  - 当前时间 > `applyEndDate` → `"closed"`。  
- 热门股票列表中展示的记录必须有有效的 `symbol`、`name`、`price`、`changePercent`、`turnover` 字段，否则应在爬虫或数据清洗阶段过滤掉。  
- `WatchItem` 必须保证唯一性（同一用户不能多次关注同一标的）。

