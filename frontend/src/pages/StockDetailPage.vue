<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import UiProLayout from "../ui-ux-pro-max/UiProLayout.vue";
import {
  fetchStockDetail,
  fetchStockHistory,
  type StockDetailResponse,
  type StockHistoryBar,
} from "../services/hotStocksApi";

type HistoryRange = "1m" | "3m" | "6m" | "1y";

const route = useRoute();
const loading = ref(true);
const error = ref<string | null>(null);
const detail = ref<StockDetailResponse | null>(null);

const historyRange = ref<HistoryRange>("6m");
const historyLoading = ref(false);
const historyError = ref<string | null>(null);
const historyBars = ref<StockHistoryBar[]>([]);

const priceChartEl = ref<HTMLDivElement | null>(null);
const compareChartEl = ref<HTMLDivElement | null>(null);

let echartsLib: any = null;
let g2plotLib: any = null;
let priceChart: any = null;
let compareChart: any = null;

const symbol = computed(() => String(route.params.symbol ?? "").trim());
const pageTitle = computed(() => {
  const name = detail.value?.latest?.name;
  return name ? `${name} - ${symbol.value}` : `标的详情 - ${symbol.value || "--"}`;
});

let historyRequestToken = 0;
let themeObserver: MutationObserver | null = null;

interface ChartPalette {
  text: string;
  splitLine: string;
  line: string;
  area: string;
  bar: string;
  rise: string;
  fall: string;
}

function fmt(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

function fmtDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" });
}

function marketLabel() {
  if (detail.value?.latest?.market === "SH") return "上交所";
  if (detail.value?.latest?.market === "SZ") return "深交所";
  if (detail.value?.latest?.market === "BJ") return "北交所";
  return "--";
}

async function ensureChartLibs() {
  if (!echartsLib) {
    echartsLib = await import("echarts");
  }
  if (!g2plotLib) {
    g2plotLib = await import("@antv/g2plot");
  }
}

function getCssVar(name: string, fallback: string) {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function getChartPalette(): ChartPalette {
  const mode = typeof document === "undefined" ? "dark" : document.documentElement.dataset.themeMode ?? "dark";
  const dark = mode !== "light";
  return {
    text: getCssVar("--ui-text-muted", dark ? "#8ea0b8" : "#5f6f84"),
    splitLine: dark ? "rgba(142,160,184,0.18)" : "rgba(88,111,142,0.22)",
    line: getCssVar("--ui-accent", dark ? "#4fa9ff" : "#1f63d8"),
    area: dark ? "rgba(79,169,255,0.18)" : "rgba(31,99,216,0.16)",
    bar: dark ? "rgba(93, 209, 164, 0.55)" : "rgba(28, 165, 127, 0.5)",
    rise: getCssVar("--ui-rise", dark ? "#e84d4d" : "#cf3f3f"),
    fall: getCssVar("--ui-fall", dark ? "#2fb279" : "#169f64"),
  };
}

async function loadDetail() {
  if (!symbol.value) return;
  loading.value = true;
  error.value = null;
  try {
    detail.value = await fetchStockDetail(symbol.value);
    if (historyBars.value.length > 0) {
      await nextTick();
      await renderCharts();
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  } finally {
    loading.value = false;
  }
}

async function loadHistory() {
  if (!symbol.value) return;
  const requestToken = ++historyRequestToken;
  // The chart containers are toggled by v-if during loading, so we must
  // drop previous instances before the DOM gets recreated.
  disposeCharts();
  historyLoading.value = true;
  historyError.value = null;
  let shouldRender = false;
  try {
    const res = await fetchStockHistory(symbol.value, historyRange.value);
    if (requestToken !== historyRequestToken) return;
    historyBars.value = res.data;
    shouldRender = historyBars.value.length > 0;
  } catch (e) {
    if (requestToken !== historyRequestToken) return;
    historyBars.value = [];
    historyError.value = e instanceof Error ? e.message : "历史数据加载失败";
    disposeCharts();
  } finally {
    if (requestToken !== historyRequestToken) return;
    historyLoading.value = false;
    if (shouldRender && !historyError.value) {
      await nextTick();
      await renderCharts();
    }
  }
}

function disposeCharts() {
  if (priceChart) {
    priceChart.dispose();
    priceChart = null;
  }
  if (compareChart) {
    compareChart.destroy();
    compareChart = null;
  }
}

async function renderCharts() {
  if (!priceChartEl.value || !compareChartEl.value || historyBars.value.length === 0) return;
  if (priceChartEl.value.clientWidth === 0 || compareChartEl.value.clientWidth === 0) {
    requestAnimationFrame(() => {
      void renderCharts();
    });
    return;
  }

  try {
    await ensureChartLibs();
  } catch {
    historyError.value = "图表库加载失败，请稍后重试";
    return;
  }

  const dates = historyBars.value.map((i) => i.date);
  const closes = historyBars.value.map((i) => Number(i.close.toFixed(2)));
  const volumes = historyBars.value.map((i) => Number((i.volume / 10000).toFixed(2)));
  const rotateDeg = dates.length > 72 ? 38 : dates.length > 36 ? 28 : 0;
  const axisInterval = dates.length > 84 ? Math.ceil(dates.length / 12) : "auto";
  const palette = getChartPalette();

  if (!priceChart) {
    priceChart = echartsLib.init(priceChartEl.value);
  }
  priceChart.setOption({
    backgroundColor: "transparent",
    grid: { left: 46, right: 48, top: 36, bottom: 76, containLabel: true },
    tooltip: { trigger: "axis" },
    legend: { data: ["收盘价", "成交量(万)"], textStyle: { color: palette.text } },
    xAxis: [
      {
        type: "category",
        data: dates,
        boundaryGap: false,
        axisLabel: { color: palette.text, hideOverlap: true, rotate: rotateDeg, interval: axisInterval },
      },
    ],
    yAxis: [
      { type: "value", axisLabel: { color: palette.text }, splitLine: { lineStyle: { color: palette.splitLine } } },
      { type: "value", axisLabel: { color: palette.text }, splitLine: { show: false } },
    ],
    series: [
      {
        name: "收盘价",
        type: "line",
        smooth: true,
        data: closes,
        yAxisIndex: 0,
        showSymbol: false,
        lineStyle: { width: 2, color: palette.line },
        areaStyle: { color: palette.area },
      },
      {
        name: "成交量(万)",
        type: "bar",
        data: volumes,
        yAxisIndex: 1,
        itemStyle: { color: palette.bar },
      },
    ],
  });

  if (compareChart) {
    compareChart.destroy();
  }
  const DualAxes = g2plotLib.DualAxes;
  compareChart = new DualAxes(compareChartEl.value, {
    autoFit: true,
    appendPadding: [12, 12, 30, 8],
    data: [historyBars.value, historyBars.value],
    xField: "date",
    yField: ["close", "changePercent"],
    geometryOptions: [
      {
        geometry: "line",
        smooth: true,
        color: palette.line,
        lineStyle: { lineWidth: 2 },
      },
      {
        geometry: "column",
        color: (datum: Record<string, unknown>) =>
          Number(datum.changePercent ?? 0) >= 0 ? palette.rise : palette.fall,
      },
    ],
    xAxis: { label: { formatter: (v: string) => v.slice(5) } },
    yAxis: {
      close: { nice: true },
      changePercent: { label: { formatter: (v: string) => `${Number(v).toFixed(1)}%` } },
    },
    tooltip: {
      formatter: (datum: Record<string, unknown>) => ({
        name: fmtDate(String(datum.date ?? "")),
        value: `收盘 ${Number(datum.close ?? 0).toFixed(2)} / 涨跌 ${Number(datum.changePercent ?? 0).toFixed(2)}%`,
      }),
    },
  });
  compareChart.render();
}

function resizeCharts() {
  priceChart?.resize();
  if (compareChart && compareChartEl.value) {
    compareChart.changeSize(compareChartEl.value.clientWidth, compareChartEl.value.clientHeight);
  }
}

onMounted(async () => {
  await loadDetail();
  await loadHistory();
  if (typeof window !== "undefined") {
    window.addEventListener("resize", resizeCharts);
  }
  if (typeof document !== "undefined") {
    themeObserver = new MutationObserver(() => {
      requestAnimationFrame(() => {
        resizeCharts();
        if (historyBars.value.length > 0 && !historyLoading.value) {
          void renderCharts();
        }
      });
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme-mode"],
    });
  }
});

watch(
  () => symbol.value,
  async () => {
    disposeCharts();
    await loadDetail();
    await loadHistory();
  }
);

watch(
  () => detail.value?.latest?.symbol,
  async () => {
    if (detail.value?.latest && historyBars.value.length > 0) {
      await nextTick();
      await renderCharts();
    }
  }
);

watch(
  () => historyRange.value,
  async () => {
    await loadHistory();
  }
);

onUnmounted(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("resize", resizeCharts);
  }
  if (themeObserver) {
    themeObserver.disconnect();
    themeObserver = null;
  }
  disposeCharts();
});
</script>

<template>
  <UiProLayout :title="pageTitle">
    <section class="stock-detail-page">
      <div v-if="loading" class="state">加载中...</div>
      <div v-else-if="error" class="state error">{{ error }}</div>
      <template v-else-if="detail && detail.latest">
        <div class="summary-grid">
          <article class="panel">
            <h3>基础信息</h3>
            <p>{{ detail.latest.name }} ({{ detail.latest.symbol }}) · {{ marketLabel() }}</p>
            <p>价格：{{ detail.latest.price.toFixed(2) }}</p>
            <p>涨跌幅：{{ detail.latest.changePercent >= 0 ? '+' : '' }}{{ detail.latest.changePercent.toFixed(2) }}%</p>
            <p>成交额：{{ (detail.latest.turnover / 1e8).toFixed(2) }} 亿</p>
            <p>成交量：{{ detail.latest.volume.toLocaleString() }}</p>
            <p>关注状态：{{ detail.watch.watching ? `已关注（${detail.watch.groupName ?? '未分组'}）` : '未关注' }}</p>
          </article>

          <article class="panel">
            <div class="history-head">
              <h3>股票历史数据查询</h3>
              <div class="history-actions">
                <el-select v-model="historyRange" style="width: 96px" size="small">
                  <el-option label="1个月" value="1m" />
                  <el-option label="3个月" value="3m" />
                  <el-option label="6个月" value="6m" />
                  <el-option label="1年" value="1y" />
                </el-select>
                <el-button size="small" @click="loadHistory" :loading="historyLoading">查询</el-button>
              </div>
            </div>
            <p class="history-hint">ECharts：收盘价与成交量趋势</p>
            <div v-if="historyError" class="state error">{{ historyError }}</div>
            <div v-else-if="historyLoading" class="state">历史数据加载中...</div>
            <div v-else-if="historyBars.length === 0" class="state">暂无可用历史数据</div>
            <div v-else ref="priceChartEl" class="chart-box"></div>
          </article>
        </div>

        <article class="panel">
          <p class="history-hint">AntV：收盘价与涨跌幅双轴对比</p>
          <div ref="compareChartEl" class="chart-box chart-box-lg"></div>
        </article>

        <article class="panel notifications">
          <h3>提醒记录（最近 {{ detail.notifications.length }} 条）</h3>
          <ul v-if="detail.notifications.length" class="notification-list">
            <li v-for="item in detail.notifications" :key="item.id">
              <span>{{ item.message }}</span>
              <time>{{ fmt(item.createdAt) }}</time>
            </li>
          </ul>
          <p v-else class="empty">暂无提醒记录</p>
        </article>
      </template>
    </section>
  </UiProLayout>
</template>

<style scoped>
.stock-detail-page {
  border: 1px solid rgba(123, 150, 187, 0.26);
  background: linear-gradient(170deg, rgba(16, 24, 37, 0.88), rgba(8, 13, 22, 0.95));
  border-radius: var(--ui-radius);
  padding: 0.72rem;
  display: grid;
  gap: 0.5rem;
}

.summary-grid {
  display: grid;
  grid-template-columns: minmax(220px, 320px) minmax(0, 1fr);
  gap: 0.5rem;
}

.panel {
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: var(--ui-radius-sm);
  background: linear-gradient(160deg, rgba(22, 30, 43, 0.8), rgba(11, 16, 25, 0.92));
  padding: 0.58rem;
}

.panel h3 {
  margin: 0 0 0.4rem;
  font-size: 0.8rem;
}

.panel p {
  margin: 0 0 0.24rem;
  font-size: 0.72rem;
  color: var(--ui-text-muted);
}

.history-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.34rem;
}

.history-actions {
  display: flex;
  align-items: center;
  gap: 0.32rem;
}

.history-hint {
  margin: 0 0 0.35rem;
}

.chart-box {
  width: 100%;
  height: 300px;
}

.chart-box-lg {
  height: 340px;
}

.notifications {
  margin-top: 0.1rem;
}

.notification-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
}

.notification-list li {
  display: flex;
  justify-content: space-between;
  gap: 0.8rem;
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: 7px;
  padding: 0.3rem 0.4rem;
  font-size: 0.7rem;
}

.notification-list time {
  color: var(--ui-text-muted);
  white-space: nowrap;
}

.state {
  padding: 0.75rem;
  border-radius: var(--ui-radius-sm);
  border: 1px dashed rgba(121, 151, 192, 0.34);
  color: var(--ui-text-muted);
}

.state.error {
  color: #ff8f8f;
}

.empty {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.72rem;
}

@media (max-width: 920px) {
  .summary-grid {
    grid-template-columns: 1fr;
  }
}
</style>
