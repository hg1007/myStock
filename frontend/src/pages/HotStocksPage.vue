<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import { fetchHotStocks, type HotStockFilter, type HotStockItem } from "../services/hotStocksApi";
import { fetchMarketOverview, type MarketOverviewSnapshot } from "../services/marketApi";
import HotStockRow from "../components/hot-stocks/HotStockRow.vue";
import UiProLayout from "../ui-ux-pro-max/UiProLayout.vue";

const FILTER_CACHE_KEY = "hot-stocks-filters";

const list = ref<HotStockItem[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const overview = ref<MarketOverviewSnapshot | null>(null);
const overviewLoading = ref(true);
const overviewError = ref<string | null>(null);
const updatedAt = ref<string | null>(null);
const sourceMeta = ref<{
  source: "hs300" | "csi500" | "hot" | "fallback-hot" | "cache" | "sample";
  sourceLabel: string;
  provider: string;
  providerUrl: string;
  officialReference?: string;
  count: number;
  updatedAt: string;
} | null>(null);
const sortBy = ref<"turnover" | "changePercent" | "volume">("turnover");
const isMobile = ref(false);
const page = ref(1);
const pageSize = 24;
const visibleCount = ref(20);
const lastCrawl = ref<{
  at: string;
  message: string;
  warning: string | null;
  mode: "hs300" | "csi500" | "hot";
  hotStocks: {
    source?: "hs300" | "csi500" | "hot" | "fallback-hot" | "cache" | "sample";
    count?: number;
    reason?: string;
  } | null;
} | null>(null);

const filters = ref<HotStockFilter>({
  keyword: "",
  market: "ALL",
  pool: "ALL",
  changeMode: "all",
});

function saveFilters() {
  localStorage.setItem(FILTER_CACHE_KEY, JSON.stringify({ sortBy: sortBy.value, filters: filters.value }));
}

function loadFilters() {
  const raw = localStorage.getItem(FILTER_CACHE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as { sortBy?: typeof sortBy.value; filters?: HotStockFilter };
    if (parsed.sortBy) sortBy.value = parsed.sortBy;
    if (parsed.filters) {
      filters.value = {
        keyword: parsed.filters.keyword ?? "",
        market: parsed.filters.market ?? "ALL",
        pool: parsed.filters.pool ?? "ALL",
        changeMode: parsed.filters.changeMode ?? "all",
      };
    }
  } catch {
    // ignore invalid cache
  }
}

function modeLabel(mode: "hs300" | "csi500" | "hot"): string {
  if (mode === "hs300") return "沪深300";
  if (mode === "csi500") return "中证500";
  return "热门";
}

function sourceLabel(source?: "hs300" | "csi500" | "hot" | "fallback-hot" | "cache" | "sample"): string {
  if (source === "hs300") return "沪深300成分股";
  if (source === "csi500") return "中证500成分股";
  if (source === "hot") return "全市场热门池";
  if (source === "fallback-hot") return "全市场热门池（回退）";
  if (source === "cache") return "本地缓存（回退）";
  if (source === "sample") return "示例数据（兜底）";
  return "未知";
}

function autoPoolByCrawl(detail: typeof lastCrawl.value): HotStockFilter["pool"] {
  const source = detail?.hotStocks?.source;
  if (source === "hs300") return "hs300";
  if (source === "csi500") return "csi500";
  if (source === "hot" || source === "fallback-hot") return "hot";
  if (detail?.mode === "hs300") return "hs300";
  if (detail?.mode === "csi500") return "csi500";
  if (detail?.mode === "hot") return "hot";
  return "ALL";
}

function handleCrawlersDone(event: Event) {
  const detail = (event as CustomEvent).detail as Partial<NonNullable<typeof lastCrawl.value>> | undefined;
  const isHotStocksDetail =
    !!detail &&
    typeof detail.at === "string" &&
    (detail.mode === "hs300" || detail.mode === "csi500" || detail.mode === "hot") &&
    typeof detail.message === "string";
  if (isHotStocksDetail) {
    const normalized: NonNullable<typeof lastCrawl.value> = {
      at: detail.at!,
      message: detail.message!,
      warning: detail.warning ?? null,
      mode: detail.mode!,
      hotStocks: detail.hotStocks ?? null,
    };
    lastCrawl.value = normalized;
    const pool = autoPoolByCrawl(normalized);
    if (pool && pool !== "ALL") {
      filters.value.pool = pool;
    }
  }
  load();
  loadOverview();
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchHotStocks(sortBy.value, filters.value);
    list.value = res.data;
    updatedAt.value = res.updatedAt;
    sourceMeta.value = res.meta ?? null;
    page.value = 1;
    visibleCount.value = 20;
    saveFilters();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  } finally {
    loading.value = false;
  }
}

async function loadOverview() {
  overviewLoading.value = true;
  overviewError.value = null;
  try {
    overview.value = await fetchMarketOverview();
  } catch (e) {
    overviewError.value = e instanceof Error ? e.message : "市场快照加载失败";
  } finally {
    overviewLoading.value = false;
  }
}

function resetFilters() {
  filters.value = { keyword: "", market: "ALL", pool: "ALL", changeMode: "all" };
  load();
}

const totalPages = computed(() => Math.max(1, Math.ceil(list.value.length / pageSize)));

const displayList = computed(() => {
  if (isMobile.value) {
    return list.value.slice(0, visibleCount.value);
  }
  const start = (page.value - 1) * pageSize;
  return list.value.slice(start, start + pageSize);
});

function formatBeijing(ts: string | null): string {
  if (!ts) return "";
  return new Date(ts).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
  });
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function updateIsMobile() {
  if (typeof window === "undefined") return;
  isMobile.value = window.innerWidth < 768;
}

function handleScroll() {
  if (!isMobile.value || loading.value || typeof window === "undefined" || typeof document === "undefined") return;
  const scrollBottom = window.innerHeight + window.scrollY;
  const docHeight = document.documentElement.scrollHeight;
  if (docHeight - scrollBottom < 200 && visibleCount.value < list.value.length) {
    visibleCount.value = Math.min(visibleCount.value + 20, list.value.length);
  }
}

function goPage(target: number) {
  const next = Math.min(Math.max(1, target), totalPages.value);
  if (next === page.value) return;
  page.value = next;
  if (typeof window !== "undefined") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

onMounted(() => {
  updateIsMobile();
  loadFilters();
  load();
  loadOverview();
  if (typeof window !== "undefined") {
    window.addEventListener("resize", updateIsMobile);
    window.addEventListener("scroll", handleScroll);
    window.addEventListener("crawlers-done", handleCrawlersDone);
  }
});

onUnmounted(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("resize", updateIsMobile);
    window.removeEventListener("scroll", handleScroll);
    window.removeEventListener("crawlers-done", handleCrawlersDone);
  }
});
</script>

<template>
  <UiProLayout title="热门股票">
    <div class="hot-stocks-page">
      <div class="market-snapshot">
          <div class="market-snapshot-head">
            <span class="market-snapshot-title">市场快照</span>
            <span v-if="overview?.takenAt" class="market-snapshot-time">
              更新时间（北京时间）：{{ formatBeijing(overview.takenAt) }}
            </span>
          </div>

          <div v-if="overviewLoading" class="market-snapshot-state">市场快照加载中...</div>
          <div v-else-if="overviewError" class="market-snapshot-state error">
            {{ overviewError }}
            <el-button plain size="small" @click="loadOverview">重试</el-button>
          </div>

          <div v-else-if="overview" class="market-snapshot-grid">
            <div class="market-snapshot-card">
              <div class="market-snapshot-card-title">大宗商品</div>
              <div class="market-snapshot-rows">
                <div class="market-snapshot-row">
                  <span class="label">黄金</span>
                  <span v-if="overview.commodities.gold" class="value">
                    {{ overview.commodities.gold.price.toFixed(2) }} {{ overview.commodities.gold.unit }}
                    <span :class="['change', overview.commodities.gold.changePercent >= 0 ? 'up' : 'down']">
                      {{ formatSigned(overview.commodities.gold.changePercent) }}
                    </span>
                  </span>
                  <span v-else class="muted">暂无</span>
                </div>
                <div class="market-snapshot-row">
                  <span class="label">白银</span>
                  <span v-if="overview.commodities.silver" class="value">
                    {{ overview.commodities.silver.price.toFixed(2) }} {{ overview.commodities.silver.unit }}
                    <span :class="['change', overview.commodities.silver.changePercent >= 0 ? 'up' : 'down']">
                      {{ formatSigned(overview.commodities.silver.changePercent) }}
                    </span>
                  </span>
                  <span v-else class="muted">暂无</span>
                </div>
                <div class="market-snapshot-row">
                  <span class="label">原油</span>
                  <span v-if="overview.commodities.oil" class="value">
                    {{ overview.commodities.oil.price.toFixed(2) }} {{ overview.commodities.oil.unit }}
                    <span :class="['change', overview.commodities.oil.changePercent >= 0 ? 'up' : 'down']">
                      {{ formatSigned(overview.commodities.oil.changePercent) }}
                    </span>
                  </span>
                  <span v-else class="muted">暂无</span>
                </div>
              </div>
            </div>

            <div class="market-snapshot-card">
              <div class="market-snapshot-card-title">汇率</div>
              <div class="market-snapshot-rows">
                <div class="market-snapshot-row">
                  <span class="label">USD/CNY</span>
                  <span v-if="overview.fx.usdCny" class="value">{{ overview.fx.usdCny.rate.toFixed(4) }}</span>
                  <span v-else class="muted">暂无</span>
                </div>
              </div>
            </div>

            <div class="market-snapshot-card">
              <div class="market-snapshot-card-title">A 股指数</div>
              <div class="market-snapshot-rows">
                <div v-for="idx in overview.indices.cn" :key="idx.symbol" class="market-snapshot-row">
                  <span class="label">{{ idx.name }}</span>
                  <span class="value">
                    {{ idx.price.toFixed(2) }}
                    <span :class="['change', idx.changePercent >= 0 ? 'up' : 'down']">
                      {{ formatSigned(idx.changePercent) }}
                    </span>
                  </span>
                </div>
                <div v-if="overview.indices.cn.length === 0" class="muted">暂无</div>
              </div>
            </div>

            <div class="market-snapshot-card">
              <div class="market-snapshot-card-title">美股指数</div>
              <div class="market-snapshot-rows">
                <div v-for="idx in overview.indices.us" :key="idx.symbol" class="market-snapshot-row">
                  <span class="label">{{ idx.name }}</span>
                  <span class="value">
                    {{ idx.price.toFixed(2) }}
                    <span :class="['change', idx.changePercent >= 0 ? 'up' : 'down']">
                      {{ formatSigned(idx.changePercent) }}
                    </span>
                  </span>
                </div>
                <div v-if="overview.indices.us.length === 0" class="muted">暂未接入</div>
              </div>
            </div>
          </div>
        </div>

      <section class="board">
     
        <div v-if="lastCrawl" class="crawl-result" :class="{ warn: !!lastCrawl.warning }">
          <span class="crawl-result-title">最近抓取结果</span>
          <span class="crawl-result-text">
            {{ formatBeijing(lastCrawl.at) }} ｜ 模式：{{ modeLabel(lastCrawl.mode) }} ｜ 来源：{{
              sourceLabel(lastCrawl.hotStocks?.source)
            }} ｜ 数量：{{ lastCrawl.hotStocks?.count ?? "-" }}
          </span>
          <span class="crawl-result-text">{{ lastCrawl.message }}</span>
          <span v-if="lastCrawl.warning" class="crawl-result-text warning">{{ lastCrawl.warning }}</span>
          <span v-if="lastCrawl.hotStocks?.reason" class="crawl-result-text warning">
            详情：{{ lastCrawl.hotStocks.reason }}
          </span>
        </div>

        <div class="toolbar">
          <label class="field">
            <span>排序方式</span>
            <el-select v-model="sortBy" class="sort-select" @change="load">
              <el-option value="turnover" label="按成交额" />
              <el-option value="changePercent" label="按涨跌幅" />
              <el-option value="volume" label="按成交量" />
            </el-select>
          </label>
          <span v-if="updatedAt" class="updated-at">最近更新（北京时间）：{{ formatBeijing(updatedAt) }}</span>
        </div>

        <div class="filters">
          <el-input v-model="filters.keyword" placeholder="关键词/代码" clearable />
          <el-select v-model="filters.pool">
            <el-option value="ALL" label="全部数据池" />
            <el-option value="hs300" label="沪深300" />
            <el-option value="csi500" label="中证500" />
            <el-option value="hot" label="热门" />
          </el-select>
          <el-select v-model="filters.market">
            <el-option value="ALL" label="全部市场" />
            <el-option value="SH" label="上交所" />
            <el-option value="SZ" label="深交所" />
            <el-option value="BJ" label="北交所" />
          </el-select>
          <el-select v-model="filters.changeMode">
            <el-option value="all" label="全部涨跌" />
            <el-option value="up" label="仅上涨" />
            <el-option value="down" label="仅下跌" />
          </el-select>
          <el-button type="primary" @click="load">应用筛选</el-button>
          <el-button plain @click="resetFilters">重置</el-button>
        </div>

        <div v-if="loading" class="state">加载中...</div>
        <div v-else-if="error" class="state error">{{ error }} <el-button plain @click="load">重试</el-button></div>

        <ul v-else class="list">
          <li v-for="item in displayList" :key="item.symbol" class="list-item">
            <HotStockRow :item="item" />
          </li>
        </ul>

        <div v-if="!isMobile && totalPages > 1" class="pagination">
          <el-button plain :disabled="page === 1" @click="goPage(page - 1)">上一页</el-button>
          <span class="page-info">第 {{ page }} / {{ totalPages }} 页</span>
          <el-button plain :disabled="page === totalPages" @click="goPage(page + 1)">下一页</el-button>
        </div>

        <footer class="source-foot">
          <span class="source-text">
            数据来源：{{ sourceMeta?.sourceLabel ?? "未知" }} · 提供方：{{ sourceMeta?.provider ?? "未知" }}
          </span>
        </footer>
      </section>
    </div>
  </UiProLayout>
</template>

<style scoped>
.hot-stocks-page {
  display: flex;
  flex-direction: column;
  gap: 0.62rem;
}

.board {
  border: 1px solid rgba(123, 150, 187, 0.26);
  background: linear-gradient(170deg, rgba(16, 24, 37, 0.88), rgba(8, 13, 22, 0.95));
  border-radius: var(--ui-radius);
  padding: 0.7rem;
}

.market-snapshot {
  margin-bottom: 0.62rem;
  padding: 0.52rem 0.58rem;
  border-radius: 10px;
  border: 1px solid rgba(121, 151, 192, 0.26);
  background: linear-gradient(
    160deg,
    color-mix(in oklab, rgba(18, 27, 44, 0.56) 86%, var(--ui-accent) 14%),
    color-mix(in oklab, rgba(18, 27, 44, 0.56) 94%, transparent)
  );
}

.market-snapshot-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.8rem;
  flex-wrap: wrap;
  margin-bottom: 0.5rem;
}

.market-snapshot-title {
  font-size: 0.7rem;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: color-mix(in oklab, var(--ui-accent) 60%, var(--ui-text) 40%);
  font-weight: 700;
}

.market-snapshot-time {
  font-size: 0.68rem;
  color: var(--ui-text-muted);
  font-family: "Roboto Mono", monospace;
}

.market-snapshot-state {
  padding: 0.62rem;
  border-radius: var(--ui-radius-sm);
  border: 1px dashed rgba(121, 151, 192, 0.34);
  color: var(--ui-text-muted);
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.market-snapshot-state.error {
  color: #ff8f8f;
  border-color: rgba(255, 90, 90, 0.4);
}

.market-snapshot-grid {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 0.5rem;
}

.market-snapshot-card {
  grid-column: span 6;
  padding: 0.56rem 0.6rem;
  border-radius: var(--ui-radius-sm);
  border: 1px solid rgba(121, 151, 192, 0.22);
  background: rgba(12, 18, 30, 0.55);
}

.market-snapshot-card-title {
  margin: 0 0 0.45rem;
  font-size: 0.66rem;
  font-weight: 650;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--ui-text-muted);
}

.market-snapshot-rows {
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
}

.market-snapshot-row {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.78rem;
}

.market-snapshot-row .label {
  color: var(--ui-text-muted);
}

.market-snapshot-row .value {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  color: var(--ui-text);
  font-family: "Roboto Mono", monospace;
}

.market-snapshot-row .muted {
  color: var(--ui-text-muted);
  font-size: 0.74rem;
}

.market-snapshot-row .change {
  font-size: 0.69rem;
}

.market-snapshot-row .change.up {
  color: var(--ui-rise);
}

.market-snapshot-row .change.down {
  color: var(--ui-fall);
}

.market-snapshot-grid .muted {
  color: var(--ui-text-muted);
  font-size: 0.74rem;
}

.crawl-result {
  display: grid;
  gap: 0.24rem;
  margin-bottom: 0.62rem;
  padding: 0.52rem 0.58rem;
  border-radius: 10px;
  border: 1px solid color-mix(in oklab, var(--ui-accent) 34%, var(--ui-border) 66%);
  background: linear-gradient(
    160deg,
    color-mix(in oklab, var(--ui-panel-bg-soft) 82%, var(--ui-accent) 18%),
    color-mix(in oklab, var(--ui-panel-bg-soft) 90%, transparent)
  );
}

.crawl-result.warn {
  border-color: color-mix(in oklab, #f2a84d 54%, var(--ui-border) 46%);
  background: linear-gradient(
    160deg,
    color-mix(in oklab, var(--ui-panel-bg-soft) 80%, #f2a84d 20%),
    color-mix(in oklab, var(--ui-panel-bg-soft) 92%, transparent)
  );
}

.crawl-result-title {
  font-size: 0.7rem;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: color-mix(in oklab, var(--ui-accent) 60%, var(--ui-text) 40%);
  font-weight: 700;
}

.crawl-result-text {
  font-size: 0.72rem;
  color: var(--ui-text-muted);
}

.crawl-result-text.warning {
  color: color-mix(in oklab, #f2a84d 72%, var(--ui-text) 28%);
}

.toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.8rem;
  flex-wrap: wrap;
  margin-bottom: 0.56rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.69rem;
  color: var(--ui-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.sort-select {
  min-width: 10rem;
}

.updated-at {
  font-size: 0.7rem;
  color: var(--ui-text-muted);
  font-family: "Roboto Mono", monospace;
}

.filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 0.36rem;
  margin-bottom: 0.56rem;
}

.filters :deep(.el-input),
.filters :deep(.el-select) {
  width: 100%;
}

.state {
  padding: 0.75rem;
  border-radius: var(--ui-radius-sm);
  border: 1px dashed rgba(121, 151, 192, 0.34);
  color: var(--ui-text-muted);
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.state.error {
  color: #ff8f8f;
  border-color: rgba(255, 90, 90, 0.4);
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(286px, 1fr));
  gap: 0.5rem;
}

.list-item {
  margin: 0;
}

.pagination {
  margin-top: 0.62rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.54rem;
}

.page-info {
  color: var(--ui-text-muted);
  font-size: 0.74rem;
  font-family: "Roboto Mono", monospace;
}

.source-foot {
  margin-top: 0.68rem;
  display: flex;
  justify-content: flex-end;
}

.source-text {
  font-size: 0.63rem;
  color: color-mix(in oklab, var(--ui-text-muted) 88%, transparent);
  letter-spacing: 0.01em;
  user-select: text;
}

@media (max-width: 620px) {
  .board {
    padding: 0.6rem;
  }

  .market-snapshot {
    padding: 0.5rem 0.55rem;
  }

  .market-snapshot-card {
    grid-column: span 12;
  }

  .sort-select {
    min-width: 9.4rem;
  }
}
</style>
