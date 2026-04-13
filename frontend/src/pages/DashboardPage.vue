<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import UiProLayout from "../ui-ux-pro-max/UiProLayout.vue";
import MarketOverviewPanel from "../components/MarketOverviewPanel.vue";
import { fetchHotStocks, type HotStockItem } from "../services/hotStocksApi";
import { fetchIpos, type IpoItem } from "../services/iposApi";
import { fetchAshareBreadth, type AshareBreadth } from "../services/marketApi";
import { crawlDashboardOverview, fetchDashboardOverview, type DashboardOverviewSnapshot } from "../services/dashboardApi";
import { useWatchStore } from "../store/watch";
import {
  ArrowDown,
  ArrowUp,
  Bell,
  CollectionTag,
  DataLine,
  RefreshRight,
  SetUp,
  TrendCharts,
  Top,
  Bottom,
  PieChart,
  Histogram,
  InfoFilled,
} from "@element-plus/icons-vue";

const SETTINGS_KEY = "dashboard-settings-v1";

const hotList = ref<HotStockItem[]>([]);
const ipos = ref<IpoItem[]>([]);
const marketBreadth = ref<AshareBreadth | null>(null);
const dashboardOverview = ref<DashboardOverviewSnapshot | null>(null);
const loading = ref(true);
const chartLoading = ref(true);
const overviewCrawlerLoading = ref(false);
const error = ref<string | null>(null);
const store = useWatchStore();

const chartMetric = ref<"turnover" | "changePercent" | "volume">("turnover");
const chartTopN = ref<8 | 12 | 20>(12);
const focusSymbol = ref<string | null>(null);
const chartError = ref<string | null>(null);
const trendChartEl = ref<HTMLDivElement | null>(null);
const structureChartEl = ref<HTMLDivElement | null>(null);
let echartsLib: any = null;
let trendChart: any = null;
let structureChart: any = null;
let themeObserver: MutationObserver | null = null;

interface ChartPalette {
  text: string;
  splitLine: string;
  accent: string;
  focus: string;
  rise: string;
  fall: string;
  sh: string;
  sz: string;
  bj: string;
  compareLine: string;
}

type ModuleKey = "overview" | "hot" | "ipo" | "notifications";
interface DashboardSettings {
  order: ModuleKey[];
  visible: Record<ModuleKey, boolean>;
}

const moduleLabels: Record<ModuleKey, string> = {
  overview: "市场总览",
  hot: "热门股票",
  ipo: "新股打新",
  notifications: "提醒",
};

const settings = ref<DashboardSettings>({
  order: ["overview", "hot", "ipo", "notifications"],
  visible: { overview: true, hot: true, ipo: true, notifications: true },
});

const totalTurnover = computed(() => hotList.value.reduce((sum, i) => sum + i.turnover, 0));
const hasFullMarketBreadth = computed(
  () => (marketBreadth.value?.source ?? "unavailable") !== "unavailable" && (marketBreadth.value?.total ?? 0) > 1000
);
const breadthSourceLabel = computed(() => {
  const source = marketBreadth.value?.source ?? "unavailable";
  if (source === "multi-source") return "多源校验";
  if (source === "sina-node") return "新浪节点";
  if (source === "eastmoney-clist") return "东方财富列表";
  return "不可用";
});
const breadthCoverageText = computed(() => {
  const total = marketBreadth.value?.total ?? 0;
  const fetched = marketBreadth.value?.fetched ?? total;
  if (!total) return "--";
  const ratio = ((fetched / total) * 100).toFixed(1);
  return `${fetched}/${total} (${ratio}%)`;
});
const breadthProvidersText = computed(() => {
  const providers = marketBreadth.value?.providers ?? [];
  if (providers.length === 0) return "--";
  return providers
    .map((p) => `${p.source === "sina-node" ? "新浪" : "东财"}: ${p.fetched}/${p.total}`)
    .join(" | ");
});
const breadthTooltipHtml = computed(
  () =>
    `来源：${breadthSourceLabel.value}<br/>覆盖：${breadthCoverageText.value}<br/>明细：${breadthProvidersText.value}`
);
const effectiveBreadth = computed(() => (hasFullMarketBreadth.value ? marketBreadth.value : null));
const marketUpCount = computed<number | null>(() => effectiveBreadth.value?.up ?? null);
const marketDownCount = computed<number | null>(() => effectiveBreadth.value?.down ?? null);
const marketFlatCount = computed<number | null>(() => effectiveBreadth.value?.flat ?? null);
const marketTotalCount = computed<number | null>(() => effectiveBreadth.value?.total ?? null);
const avgChangePercent = computed(() => {
  if (!hotList.value.length) return 0;
  return hotList.value.reduce((sum, i) => sum + i.changePercent, 0) / hotList.value.length;
});
const openIpoCount = computed(() => ipos.value.filter((i) => i.status === "open").length);
const unreadCount = computed(() => store.notifications.filter((n) => !n.read).length);
const kpiHotTurnover = computed(() => dashboardOverview.value?.cards.hotTurnover ?? totalTurnover.value);
const kpiMarketUp = computed<number | null>(() => dashboardOverview.value?.cards.marketUp ?? marketUpCount.value);
const kpiMarketDown = computed<number | null>(() => dashboardOverview.value?.cards.marketDown ?? marketDownCount.value);
const kpiMarketFlat = computed<number | null>(() => dashboardOverview.value?.cards.marketFlat ?? marketFlatCount.value);
const kpiMarketTotal = computed<number | null>(() => dashboardOverview.value?.cards.marketTotal ?? marketTotalCount.value);
const kpiOpenIpoCount = computed(() => dashboardOverview.value?.cards.openIpoCount ?? openIpoCount.value);
const kpiUnreadCount = computed(() => dashboardOverview.value?.cards.unreadCount ?? unreadCount.value);
const kpiAvgChangePercent = computed(() => dashboardOverview.value?.cards.avgChangePercent ?? avgChangePercent.value);
const marketPulseSegments = computed(() => {
  const up = Number(kpiMarketUp.value ?? 0);
  const flat = Number(kpiMarketFlat.value ?? 0);
  const down = Number(kpiMarketDown.value ?? 0);
  const total = Number(kpiMarketTotal.value ?? up + flat + down);
  const safe = total > 0 ? total : 1;
  return [
    { key: "up", label: "上涨", value: up, percent: (up / safe) * 100, className: "pulse-up" },
    { key: "flat", label: "平盘", value: flat, percent: (flat / safe) * 100, className: "pulse-flat" },
    { key: "down", label: "下跌", value: down, percent: (down / safe) * 100, className: "pulse-down" },
  ];
});
const ipoStatusCapsules = computed(() => {
  const open = ipos.value.filter((i) => i.status === "open").length;
  const upcoming = ipos.value.filter((i) => i.status === "upcoming").length;
  const closed = ipos.value.filter((i) => i.status === "closed").length;
  const max = Math.max(1, open, upcoming, closed);
  return [
    { key: "open", label: "申购中", value: open, ratio: open / max, className: "capsule-open" },
    { key: "upcoming", label: "待申购", value: upcoming, ratio: upcoming / max, className: "capsule-upcoming" },
    { key: "closed", label: "已结束", value: closed, ratio: closed / max, className: "capsule-closed" },
  ];
});
const ipoCapsuleTotal = computed(() => ipoStatusCapsules.value.reduce((sum, item) => sum + item.value, 0));
const ipoOpenPercent = computed(() => {
  const total = ipoCapsuleTotal.value;
  if (total <= 0) return 0;
  const open = ipoStatusCapsules.value.find((i) => i.key === "open")?.value ?? 0;
  return (open / total) * 100;
});

const strongest = computed(() => [...hotList.value].sort((a, b) => b.changePercent - a.changePercent)[0] ?? null);
const weakest = computed(() => [...hotList.value].sort((a, b) => a.changePercent - b.changePercent)[0] ?? null);
const themeMode = ref<"dark" | "light">("dark");

const overviewPanelKey = ref(0);
const overviewPage = ref(1);
const overviewPageSize = 10;
const overviewTotal = computed(() => hotList.value.length);
const overviewTableData = computed(() => {
  const start = (overviewPage.value - 1) * overviewPageSize;
  return hotList.value.slice(start, start + overviewPageSize);
});

const orderedModules = computed(() => settings.value.order);
const visibleModules = computed(() => orderedModules.value.filter((k) => settings.value.visible[k]));

const chartRows = computed(() => {
  const sorted = [...hotList.value].sort((a, b) => {
    if (chartMetric.value === "turnover") return b.turnover - a.turnover;
    if (chartMetric.value === "volume") return b.volume - a.volume;
    return b.changePercent - a.changePercent;
  });
  return sorted.slice(0, chartTopN.value);
});

const marketStructure = computed(() => {
  const map = new Map<string, { market: string; turnover: number; count: number; avgChange: number }>();
  for (const row of hotList.value) {
    const cur = map.get(row.market) ?? { market: row.market, turnover: 0, count: 0, avgChange: 0 };
    cur.turnover += row.turnover;
    cur.count += 1;
    cur.avgChange += row.changePercent;
    map.set(row.market, cur);
  }
  return Array.from(map.values())
    .map((item) => ({ ...item, avgChange: item.count ? item.avgChange / item.count : 0 }))
    .sort((a, b) => b.turnover - a.turnover);
});

const focusedStock = computed(() => {
  if (!focusSymbol.value) return chartRows.value[0] ?? null;
  return chartRows.value.find((i) => i.symbol === focusSymbol.value) ?? chartRows.value[0] ?? null;
});

const insightCards = computed(() => {
  const leader = strongest.value;
  const loser = weakest.value;
  const focusMarket = marketStructure.value[0];
  const focusMarketShare = totalTurnover.value > 0 && focusMarket ? (focusMarket.turnover / totalTurnover.value) * 100 : 0;
  return [
    {
      key: "leader",
      label: "领涨",
      title: leader?.name ?? "--",
      value: leader ? `${leader.changePercent >= 0 ? "+" : ""}${leader.changePercent.toFixed(2)}%` : "--",
      tone: (leader?.changePercent ?? 0) >= 0 ? "rise" : "neutral",
      meter: Math.min(100, Math.abs(leader?.changePercent ?? 0) * 6),
      sub: leader ? leader.symbol : "等待数据",
    },
    {
      key: "loser",
      label: "领跌",
      title: loser?.name ?? "--",
      value: loser ? `${loser.changePercent >= 0 ? "+" : ""}${loser.changePercent.toFixed(2)}%` : "--",
      tone: (loser?.changePercent ?? 0) < 0 ? "fall" : "neutral",
      meter: Math.min(100, Math.abs(loser?.changePercent ?? 0) * 6),
      sub: loser ? loser.symbol : "等待数据",
    },
    {
      key: "market",
      label: "交易集中市场",
      title: focusMarket?.market ?? "--",
      value: focusMarket ? `${(focusMarket.turnover / 1e8).toFixed(2)} 亿` : "--",
      tone: "accent",
      meter: Math.max(8, Math.min(100, focusMarketShare)),
      sub: focusMarket ? `占比 ${focusMarketShare.toFixed(1)}%` : "等待数据",
    },
  ];
});

function syncThemeMode() {
  if (typeof document === "undefined") return;
  themeMode.value = document.documentElement.dataset.themeMode === "light" ? "light" : "dark";
}

function insightStyle(meter: number) {
  return {
    "--meter": `${meter}%`,
  } as Record<string, string>;
}

function pulseSegmentStyle(percent: number) {
  return {
    width: `${Math.max(6, percent)}%`,
  };
}

function capsuleStyle(ratio: number) {
  return {
    "--capsule-scale": `${0.35 + ratio * 0.65}`,
  } as Record<string, string>;
}

function loadSettings() {
  const raw = localStorage.getItem(SETTINGS_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as DashboardSettings;
    const all: ModuleKey[] = ["overview", "hot", "ipo", "notifications"];
    if (Array.isArray(parsed.order) && parsed.order.length === all.length) {
      settings.value.order = parsed.order.filter((m): m is ModuleKey => all.includes(m as ModuleKey));
    }
    if (parsed.visible) {
      settings.value.visible = {
        overview: parsed.visible.overview ?? true,
        hot: parsed.visible.hot ?? true,
        ipo: parsed.visible.ipo ?? true,
        notifications: parsed.visible.notifications ?? true,
      };
    }
  } catch {
    // ignore invalid cache
  }
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings.value));
}

function moveModule(key: ModuleKey, dir: -1 | 1) {
  const arr = [...settings.value.order];
  const idx = arr.indexOf(key);
  if (idx < 0) return;
  const next = idx + dir;
  if (next < 0 || next >= arr.length) return;
  const current = arr[idx];
  const target = arr[next];
  if (!current || !target) return;
  arr[idx] = target;
  arr[next] = current;
  settings.value.order = arr;
  saveSettings();
}

function toggleModule(key: ModuleKey, value: boolean | string | number) {
  settings.value.visible[key] = Boolean(value);
  saveSettings();
}

async function loadDashboardOverviewData() {
  try {
    dashboardOverview.value = await fetchDashboardOverview();
  } catch {
    dashboardOverview.value = null;
  }
}

async function loadData() {
  loading.value = true;
  chartLoading.value = true;
  error.value = null;
  try {
    const [hotRes, ipoRes, breadthRes] = await Promise.allSettled([fetchHotStocks("turnover"), fetchIpos(), fetchAshareBreadth()]);
    if (hotRes.status !== "fulfilled" || ipoRes.status !== "fulfilled") {
      const failed = hotRes.status === "rejected" ? hotRes.reason : ipoRes.status === "rejected" ? ipoRes.reason : null;
      const message = failed instanceof Error ? failed.message : "加载失败";
      throw new Error(message);
    }
    hotList.value = hotRes.value.data.slice(0, 20);
    ipos.value = ipoRes.value.data.slice(0, 12);
    marketBreadth.value = breadthRes.status === "fulfilled" ? breadthRes.value : null;
    await store.loadNotifications();
    if (!focusSymbol.value && hotList.value[0]) {
      focusSymbol.value = hotList.value[0].symbol;
    }
    await nextTick();
    await renderCharts();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  } finally {
    loading.value = false;
    chartLoading.value = false;
  }
}

async function refreshOverviewData() {
  if (overviewCrawlerLoading.value) return;
  overviewCrawlerLoading.value = true;
  try {
    let mode: "hs300" | "csi500" | "hot" = "csi500";
    try {
      const raw = localStorage.getItem("last-crawler-result");
      if (raw) {
        const parsed = JSON.parse(raw) as { mode?: string };
        if (parsed.mode === "hs300" || parsed.mode === "csi500" || parsed.mode === "hot") {
          mode = parsed.mode;
        }
      }
    } catch {
      // ignore invalid cache
    }

    const result = await crawlDashboardOverview(mode);
    if (!result.ok) {
      throw new Error(result.error ?? "获取总览数据失败");
    }
    await loadDashboardOverviewData();
    window.dispatchEvent(
      new CustomEvent("crawlers-done", {
        detail: {
          at: new Date().toISOString(),
          message: result.message ?? "看板总览抓取完成",
          module: "dashboardOverview",
        },
      })
    );
  } catch (e) {
    error.value = e instanceof Error ? e.message : "获取总览数据失败";
  } finally {
    overviewCrawlerLoading.value = false;
  }
}

async function handleCrawlersDone(event: Event) {
  const detail = (event as CustomEvent).detail as { module?: string } | undefined;
  const module = detail?.module;
  // Market overview crawler is heavy; keep it isolated from other dashboard data refreshes.
  if (module === "marketOverview" || module === "dashboardOverview") {
    return;
  }
  await loadData();
}

async function ensureChartLibs() {
  if (!echartsLib) echartsLib = await import("echarts");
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
    splitLine: dark ? "rgba(142,160,184,0.16)" : "rgba(88,111,142,0.22)",
    accent: getCssVar("--ui-accent", dark ? "#58a6ff" : "#1d5fd0"),
    focus: dark ? "#f4b75e" : "#cb7a00",
    rise: getCssVar("--ui-rise", dark ? "#f05b5b" : "#cf3f3f"),
    fall: getCssVar("--ui-fall", dark ? "#2dbd7f" : "#169f64"),
    sh: dark ? "rgba(88,166,255,0.76)" : "rgba(29,95,208,0.68)",
    sz: dark ? "rgba(255,159,67,0.76)" : "rgba(226,130,36,0.68)",
    bj: dark ? "rgba(46,196,182,0.76)" : "rgba(31,151,140,0.68)",
    compareLine: dark ? "#9b8cff" : "#6f62db",
  };
}

function disposeCharts() {
  if (trendChart) {
    trendChart.dispose();
    trendChart = null;
  }
  if (structureChart) {
    structureChart.dispose();
    structureChart = null;
  }
}

async function renderCharts() {
  if (!trendChartEl.value || !structureChartEl.value) return;
  if (chartRows.value.length === 0 || marketStructure.value.length === 0) return;
  if (trendChartEl.value.clientWidth === 0 || structureChartEl.value.clientWidth === 0) {
    return;
  }
  chartError.value = null;

  try {
    await ensureChartLibs();
  } catch {
    chartError.value = "图表库加载失败";
    return;
  }

  if (!trendChart) {
    trendChart = echartsLib.init(trendChartEl.value);
    trendChart.on("click", (params: { data?: { symbol?: string } }) => {
      const symbol = params?.data?.symbol;
      if (symbol) {
        focusSymbol.value = symbol;
      }
    });
  }
  if (!structureChart) {
    structureChart = echartsLib.init(structureChartEl.value);
  }

  const palette = getChartPalette();

  const rawTrendPoints = chartRows.value.map((row) => {
    const turnover = Number((row.turnover / 1e8).toFixed(2));
    const volume = Number((row.volume / 10000).toFixed(2));
    const change = Number(row.changePercent.toFixed(2));
    const x = chartMetric.value === "volume" ? volume : turnover;
    const y = chartMetric.value === "changePercent" ? volume : change;
    const sizeBase = chartMetric.value === "changePercent" ? Math.abs(change) : chartMetric.value === "volume" ? turnover : volume;
    return {
      value: [x, y, sizeBase],
      symbol: row.symbol,
      name: row.name,
      market: row.market,
      turnover,
      volume,
      changePercent: change,
      itemStyle: {
        color:
          row.symbol === focusSymbol.value
            ? palette.focus
            : row.market === "SH"
              ? palette.sh
              : row.market === "SZ"
                ? palette.sz
                : palette.bj,
      },
    };
  });

  const xValues = rawTrendPoints.map((p) => Number(p.value[0] ?? 0));
  const yValues = rawTrendPoints.map((p) => Number(p.value[1] ?? 0));
  const xMin = Math.min(...xValues);
  const xMax = Math.max(...xValues);
  const yMin = Math.min(...yValues);
  const yMax = Math.max(...yValues);
  const xRange = Math.max(1, xMax - xMin);
  const yRange = Math.max(1, yMax - yMin);
  const bucketMap = new Map<string, number>();
  const trendPoints = rawTrendPoints.map((point) => {
    const x = Number(point.value[0] ?? 0);
    const y = Number(point.value[1] ?? 0);
    const key = `${Math.round((x / xRange) * 16)}_${Math.round((y / yRange) * 16)}`;
    const idx = bucketMap.get(key) ?? 0;
    bucketMap.set(key, idx + 1);
    if (idx === 0) return point;
    const angle = idx * 2.3999632297;
    const radius = Math.min(0.045, 0.012 + idx * 0.006);
    return {
      ...point,
      value: [x + Math.cos(angle) * xRange * radius, y + Math.sin(angle) * yRange * radius, point.value[2]],
    };
  });

  const sizeValues = trendPoints.map((p) => Number(p.value[2] ?? 0));
  const sizeMin = Math.min(...sizeValues);
  const sizeMax = Math.max(...sizeValues);
  const bubbleSize = (value: number[]) => {
    const base = Number(value?.[2] ?? 0);
    if (!Number.isFinite(base) || sizeMax <= sizeMin) return 24;
    const ratio = (base - sizeMin) / (sizeMax - sizeMin);
    return 10 + ratio * 18;
  };

  trendChart.setOption({
    backgroundColor: "transparent",
    animationDuration: 600,
    animationEasing: "cubicOut",
    grid: { left: 58, right: 22, top: 30, bottom: 52, containLabel: true },
    tooltip: {
      trigger: "item",
      backgroundColor: "rgba(14,22,36,0.92)",
      borderColor: "rgba(118,144,181,0.35)",
      textStyle: { color: "#e7efff" },
      formatter: (params: { data?: { name?: string; symbol?: string; turnover?: number; volume?: number; changePercent?: number; market?: string } }) => {
        const d = params.data;
        if (!d) return "";
        return [
          `${d.name ?? "--"} (${d.symbol ?? "--"})`,
          `市场 ${d.market ?? "--"}`,
          `成交额 ${Number(d.turnover ?? 0).toFixed(2)} 亿`,
          `成交量 ${Number(d.volume ?? 0).toFixed(2)} 万手`,
          `涨跌 ${Number(d.changePercent ?? 0) >= 0 ? "+" : ""}${Number(d.changePercent ?? 0).toFixed(2)}%`,
        ].join("<br/>");
      },
    },
    xAxis: {
      type: "value",
      axisLabel: { color: palette.text },
      splitLine: { lineStyle: { color: palette.splitLine } },
      axisLine: { lineStyle: { color: palette.splitLine } },
    },
    yAxis: {
      type: "value",
      axisLabel: { color: palette.text },
      splitLine: { lineStyle: { color: palette.splitLine } },
      axisLine: { lineStyle: { color: palette.splitLine } },
    },
    series: [
      {
        type: "scatter",
        data: trendPoints,
        symbolSize: (value: number[]) => bubbleSize(value),
        emphasis: {
          focus: "series",
          itemStyle: {
            borderColor: "#fff",
            borderWidth: 1.5,
            shadowBlur: 16,
            shadowColor: "rgba(255,255,255,0.28)",
          },
          label: {
            show: true,
            formatter: (params: { data?: { name?: string } }) => params.data?.name ?? "",
            color: "#fff",
            fontSize: 11,
            position: "top",
          },
        },
        itemStyle: {
          opacity: 0.84,
          borderColor: "rgba(255,255,255,0.3)",
          borderWidth: 1,
        },
      },
    ],
  });

  const structureData = marketStructure.value.map((item) => ({
    name: item.market,
    value: Number((item.turnover / 1e8).toFixed(2)),
    rawTurnover: item.turnover,
    avgChange: item.avgChange,
    count: item.count,
    itemStyle: {
      color: item.market === "SH" ? palette.sh : item.market === "SZ" ? palette.sz : palette.bj,
    },
  }));
  structureChart.setOption({
    backgroundColor: "transparent",
    animationDuration: 600,
    tooltip: {
      trigger: "item",
      formatter: (params: { data?: { name?: string; rawTurnover?: number; avgChange?: number; count?: number } }) => {
        const d = params.data;
        if (!d) return "";
        return [
          `${d.name ?? "--"}`,
          `成交额 ${(Number(d.rawTurnover ?? 0) / 1e8).toFixed(2)} 亿`,
          `平均涨跌 ${Number(d.avgChange ?? 0).toFixed(2)}%`,
          `样本数量 ${Number(d.count ?? 0)}`,
        ].join("<br/>");
      },
    },
    legend: {
      bottom: 0,
      textStyle: { color: palette.text },
      itemWidth: 12,
      itemHeight: 8,
    },
    series: [
      {
        name: "市场结构",
        type: "pie",
        radius: ["38%", "68%"],
        center: ["50%", "45%"],
        padAngle: 2,
        minAngle: 8,
        selectedMode: "single",
        label: {
          show: true,
          color: palette.text,
          formatter: "{b}\n{d}%",
          fontSize: 11,
        },
        labelLine: {
          lineStyle: { color: palette.splitLine },
        },
        itemStyle: {
          borderColor: getCssVar("--ui-panel-bg", "#0f1724"),
          borderWidth: 2,
        },
        emphasis: {
          scale: true,
          scaleSize: 8,
          itemStyle: {
            shadowBlur: 20,
            shadowColor: "rgba(17,24,39,0.45)",
          },
        },
        data: structureData,
      },
    ],
  });

}

function resizeCharts() {
  trendChart?.resize();
  structureChart?.resize();
}

onMounted(() => {
  syncThemeMode();
  loadSettings();
  loadData();
  loadDashboardOverviewData();
  if (typeof window !== "undefined") {
    window.addEventListener("resize", resizeCharts);
    window.addEventListener("crawlers-done", handleCrawlersDone);
  }
  if (typeof document !== "undefined") {
    themeObserver = new MutationObserver(() => {
      syncThemeMode();
      requestAnimationFrame(() => {
        resizeCharts();
        void renderCharts();
      });
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme-mode"],
    });
  }
});

watch([chartMetric, chartTopN], async () => {
  chartLoading.value = true;
  await nextTick();
  await renderCharts();
  chartLoading.value = false;
});

watch(
  () => hotList.value,
  async () => {
    overviewPage.value = 1;
    chartLoading.value = true;
    await nextTick();
    await renderCharts();
    chartLoading.value = false;
  },
  { deep: true }
);

onUnmounted(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("resize", resizeCharts);
    window.removeEventListener("crawlers-done", handleCrawlersDone);
  }
  if (themeObserver) {
    themeObserver.disconnect();
    themeObserver = null;
  }
  disposeCharts();
});
</script>

<template>
  <UiProLayout title="个性化看板">
    <template #title-actions>
      <el-button type="primary" plain :disabled="overviewCrawlerLoading" @click="refreshOverviewData">
        获取总览数据
      </el-button>
    </template>
    <section class="dashboard-page animate__animated animate__fadeIn anim-fast anim-soft">
      <el-row v-loading="overviewCrawlerLoading" :gutter="10" class="kpi-row">
        <el-col :xs="12" :sm="12" :md="6">
          <el-card shadow="hover" class="kpi-card">
            <template #header>
              <div class="kpi-head"><el-icon><DataLine /></el-icon><span>热门成交额</span></div>
            </template>
            <div class="kpi-value">{{ (kpiHotTurnover / 1e8).toFixed(2) }} 亿</div>
          </el-card>
        </el-col>
        <el-col :xs="12" :sm="12" :md="6">
          <el-card shadow="hover" class="kpi-card">
            <template #header>
              <div class="kpi-head">
                <el-icon><TrendCharts /></el-icon>
                <span>上涨家数(全A)</span>
                <el-tooltip raw-content placement="top" :content="breadthTooltipHtml" :show-after="220">
                  <el-icon class="kpi-help"><InfoFilled /></el-icon>
                </el-tooltip>
              </div>
            </template>
            <div class="kpi-value">{{ kpiMarketUp ?? "--" }}<span v-if="kpiMarketTotal != null"> / {{ kpiMarketTotal }}</span></div>
          </el-card>
        </el-col>
        <el-col :xs="12" :sm="12" :md="6">
          <el-card shadow="hover" class="kpi-card">
            <template #header>
              <div class="kpi-head">
                <el-icon><ArrowDown /></el-icon>
                <span>下跌家数(全A)</span>
                <el-tooltip raw-content placement="top" :content="breadthTooltipHtml" :show-after="220">
                  <el-icon class="kpi-help"><InfoFilled /></el-icon>
                </el-tooltip>
              </div>
            </template>
            <div class="kpi-value">{{ kpiMarketDown ?? "--" }}</div>
          </el-card>
        </el-col>
        <el-col :xs="12" :sm="12" :md="6">
          <el-card shadow="hover" class="kpi-card">
            <template #header>
              <div class="kpi-head">
                <el-icon><Bottom /></el-icon>
                <span>平盘家数(全A)</span>
                <el-tooltip raw-content placement="top" :content="breadthTooltipHtml" :show-after="220">
                  <el-icon class="kpi-help"><InfoFilled /></el-icon>
                </el-tooltip>
              </div>
            </template>
            <div class="kpi-value">{{ kpiMarketFlat ?? "--" }}</div>
          </el-card>
        </el-col>
        <el-col :xs="12" :sm="12" :md="6">
          <el-card shadow="hover" class="kpi-card">
            <template #header>
              <div class="kpi-head"><el-icon><CollectionTag /></el-icon><span>申购中 IPO</span></div>
            </template>
            <div class="kpi-value">{{ kpiOpenIpoCount }} 家</div>
          </el-card>
        </el-col>
        <el-col :xs="12" :sm="12" :md="6">
          <el-card shadow="hover" class="kpi-card">
            <template #header>
              <div class="kpi-head"><el-icon><Bell /></el-icon><span>未读提醒</span></div>
            </template>
            <div class="kpi-value">{{ kpiUnreadCount }}</div>
          </el-card>
        </el-col>
        <el-col :xs="12" :sm="12" :md="6">
          <el-card shadow="hover" class="kpi-card">
            <template #header>
              <div class="kpi-head"><el-icon><PieChart /></el-icon><span>平均涨跌</span></div>
            </template>
            <div class="kpi-value" :class="kpiAvgChangePercent >= 0 ? 'up' : 'down'">
              {{ kpiAvgChangePercent >= 0 ? '+' : '' }}{{ kpiAvgChangePercent.toFixed(2) }}%
            </div>
          </el-card>
        </el-col>
      </el-row>

      <el-card shadow="never" class="analytics-card" v-loading="chartLoading">
        <template #header>
          <div class="panel-header">
            <el-icon><Histogram /></el-icon><span>分析看板</span>
            <div class="chart-controls">
              <el-select v-model="chartMetric" size="small" style="width: 110px">
                <el-option label="成交额" value="turnover" />
                <el-option label="涨跌幅" value="changePercent" />
                <el-option label="成交量" value="volume" />
              </el-select>
              <el-select v-model="chartTopN" size="small" style="width: 92px">
                <el-option :value="8" label="Top 8" />
                <el-option :value="12" label="Top 12" />
                <el-option :value="20" label="Top 20" />
              </el-select>
              <el-button text @click="loadData"><el-icon><RefreshRight /></el-icon></el-button>
            </div>
          </div>
        </template>

        <transition-group name="insight-stagger" tag="div" class="insight-grid">
          <div
            v-for="card in insightCards"
            :key="card.key"
            class="insight-card"
            :class="[card.tone, `theme-${themeMode}`]"
            :style="insightStyle(card.meter)"
          >
            <span class="insight-label">{{ card.label }}</span>
            <strong>{{ card.title }}</strong>
            <span class="insight-value" :class="card.tone">{{ card.value }}</span>
            <span class="insight-sub">{{ card.sub }}</span>
            <div class="insight-meter"><i></i></div>
          </div>
        </transition-group>

        <div class="analytics-grid">
          <div class="chart-panel">
            <div class="chart-title">资金热力气泡图（点击气泡聚焦）</div>
            <div ref="trendChartEl" class="chart-box"></div>
          </div>
          <div class="chart-panel">
            <div class="chart-title">市场结构环图（成交额占比）</div>
            <div ref="structureChartEl" class="chart-box"></div>
          </div>
          <div class="chart-panel chart-mini-panel">
            <div class="panel-title-left">
              <span class="mini-title"><el-icon><Histogram /></el-icon><span>市场脉冲灯带</span></span>
            </div>
            <div class="mini-panel-shell">
              <p class="mini-subtitle">全A上涨/平盘/下跌 实时分布</p>
              <div class="pulse-wrap">
                <div class="pulse-track">
                  <div
                    v-for="seg in marketPulseSegments"
                    :key="seg.key"
                    class="pulse-segment"
                    :class="seg.className"
                    :style="pulseSegmentStyle(seg.percent)"
                    :title="`${seg.label} ${seg.value} 家 (${seg.percent.toFixed(1)}%)`"
                  ></div>
                </div>
                <div class="pulse-legend">
                  <span v-for="seg in marketPulseSegments" :key="`legend-${seg.key}`" class="pulse-item">
                    <i :class="seg.className"></i>
                    <el-icon v-if="seg.key === 'up'"><ArrowUp /></el-icon>
                    <el-icon v-else-if="seg.key === 'down'"><ArrowDown /></el-icon>
                    <el-icon v-else><Bottom /></el-icon>
                    {{ seg.label }} {{ seg.value }} 家
                  </span>
                </div>
                <div class="mini-chip-row">
                  <span v-for="seg in marketPulseSegments" :key="`chip-${seg.key}`" class="mini-chip">
                    {{ seg.label }} {{ seg.percent.toFixed(1) }}%
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div class="chart-panel chart-mini-panel">
            <div class="panel-title-left">
              <span class="mini-title"><el-icon><CollectionTag /></el-icon><span>IPO状态时间胶囊</span></span>
            </div>
            <div class="mini-panel-shell">
              <p class="mini-subtitle">申购节奏与状态密度</p>
              <div class="capsule-meta">
                <span class="mini-stat">总数 {{ ipoCapsuleTotal }}</span>
                <span class="mini-stat">申购中占比 {{ ipoOpenPercent.toFixed(1) }}%</span>
              </div>
              <div class="capsule-grid">
                <div
                  v-for="item in ipoStatusCapsules"
                  :key="item.key"
                  class="capsule-item"
                  :class="item.className"
                  :style="capsuleStyle(item.ratio)"
                >
                  <el-icon class="capsule-icon" v-if="item.key === 'open'"><Bell /></el-icon>
                  <el-icon class="capsule-icon" v-else-if="item.key === 'upcoming'"><Top /></el-icon>
                  <el-icon class="capsule-icon" v-else><Bottom /></el-icon>
                  <span class="capsule-label">{{ item.label }}</span>
                  <strong class="capsule-value">{{ item.value }}</strong>
                </div>
              </div>
            </div>
          </div>
          <div v-if="focusedStock" class="focus-panel">
            <div class="focus-title"><el-icon><PieChart /></el-icon><span>焦点标的</span></div>
            <div class="focus-name">{{ focusedStock.name }} ({{ focusedStock.symbol }})</div>
            <div class="focus-stats">
              <span>成交额 {{ (focusedStock.turnover / 1e8).toFixed(2) }} 亿</span>
              <span>成交量 {{ (focusedStock.volume / 10000).toFixed(2) }} 万手</span>
              <span :class="focusedStock.changePercent >= 0 ? 'up' : 'down'">
                涨跌 {{ focusedStock.changePercent >= 0 ? "+" : "" }}{{ focusedStock.changePercent.toFixed(2) }}%
              </span>
            </div>
          </div>
        </div>
        <el-alert v-if="chartError" :closable="false" type="warning" :title="chartError" show-icon />
      </el-card>

      <el-card shadow="never" class="settings-panel">
        <template #header>
          <div class="panel-header"><el-icon><SetUp /></el-icon><span>看板模块设置</span></div>
        </template>
        <div class="settings-grid">
          <div v-for="(key, idx) in orderedModules" :key="key" class="setting-item">
            <el-switch
              :model-value="settings.visible[key]"
              inline-prompt
              active-text="开"
              inactive-text="关"
              @change="toggleModule(key, $event)"
            />
            <span class="label">{{ moduleLabels[key] }}</span>
            <div class="sort-actions">
              <el-button class="sort-btn" type="primary" plain size="small" :disabled="idx === 0" @click="moveModule(key, -1)">
                <el-icon><Top /></el-icon>
              </el-button>
              <el-button class="sort-btn" type="primary" plain size="small" :disabled="idx === orderedModules.length - 1" @click="moveModule(key, 1)">
                <el-icon><Bottom /></el-icon>
              </el-button>
            </div>
          </div>
        </div>
      </el-card>

      <el-alert v-if="error" type="error" :closable="false" :title="error" show-icon />

      <div v-loading="loading" class="modules">
        <el-card
          v-for="key in visibleModules"
          :key="`module-${key}`"
          shadow="never"
          class="module-card"
          :class="{ 'module-overview': key === 'overview' }"
        >
          <template #header>
            <div class="panel-header">
              <el-icon v-if="key === 'overview'"><DataLine /></el-icon>
              <el-icon v-else-if="key === 'hot'"><TrendCharts /></el-icon>
              <el-icon v-else-if="key === 'ipo'"><CollectionTag /></el-icon>
              <el-icon v-else><Bell /></el-icon>
              <span>{{ moduleLabels[key] }}</span>
              <el-button
                class="refresh-btn"
                text
                :loading="false"
                @click="key === 'hot' ? refreshOverviewData() : loadData()"
              >
                <el-icon><RefreshRight /></el-icon>
              </el-button>
            </div>
          </template>

          <template v-if="key === 'overview'">
            <el-table :data="overviewTableData" size="small" stripe>
              <el-table-column prop="name" label="名称" min-width="110" />
              <el-table-column prop="symbol" label="代码" width="90" />
              <el-table-column label="涨跌" width="90">
                <template #default="scope">
                  <span :class="scope.row.changePercent >= 0 ? 'up' : 'down'">
                    <el-icon v-if="scope.row.changePercent >= 0"><ArrowUp /></el-icon>
                    <el-icon v-else><ArrowDown /></el-icon>
                    {{ scope.row.changePercent >= 0 ? '+' : '' }}{{ scope.row.changePercent.toFixed(2) }}%
                  </span>
                </template>
              </el-table-column>
              <el-table-column label="成交额(亿)" width="110">
                <template #default="scope">{{ (scope.row.turnover / 1e8).toFixed(2) }}</template>
              </el-table-column>
            </el-table>
            <el-pagination
              v-if="overviewTotal > overviewPageSize"
              v-model:current-page="overviewPage"
              :page-size="overviewPageSize"
              :total="overviewTotal"
              small
              background
              layout="prev, pager, next, total"
              class="module-pagination"
            />
          </template>

          <MarketOverviewPanel
            v-else-if="key === 'hot'"
            :key="overviewPanelKey"
            :show-crawler-actions="false"
          />

          <el-table v-else-if="key === 'ipo'" :data="ipos" size="small" stripe>
            <el-table-column prop="name" label="名称" min-width="120" />
            <el-table-column prop="symbol" label="代码" width="90" />
            <el-table-column label="状态" width="95">
              <template #default="scope">
                <el-tag
                  size="small"
                  :type="scope.row.status === 'open' ? 'warning' : scope.row.status === 'upcoming' ? 'success' : 'info'"
                >
                  {{ scope.row.status }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="申购日" min-width="140">
              <template #default="scope">{{ scope.row.applyStartDate.slice(0, 10) }}</template>
            </el-table-column>
          </el-table>

          <el-timeline v-else>
            <el-timeline-item
              v-for="item in store.notifications.slice(0, 8)"
              :key="item.id"
              :timestamp="item.createdAt.slice(0, 16).replace('T', ' ')"
              size="small"
            >
              {{ item.message }}
            </el-timeline-item>
            <p v-if="store.notifications.length === 0" class="empty">暂无提醒</p>
          </el-timeline>
        </el-card>
      </div>
    </section>
  </UiProLayout>
</template>

<style scoped>
.dashboard-page {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.kpi-row :deep(.el-card__header) {
  padding: 8px 10px;
}

.kpi-row :deep(.el-card__body) {
  padding: 10px;
}

.kpi-card {
  border-color: rgba(118, 144, 181, 0.24);
  background: var(--ui-panel-bg);
}

.kpi-head {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ui-text-muted);
  font-size: 12px;
}

.kpi-help {
  margin-left: auto;
  cursor: help;
  opacity: 0.7;
}

.kpi-help:hover {
  opacity: 1;
}

.kpi-value {
  font-size: 18px;
  font-weight: 700;
  color: var(--ui-text);
}

.analytics-card,
.settings-panel,
.module-card {
  border-color: rgba(118, 144, 181, 0.24);
  background: var(--ui-panel-bg);
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ui-text);
  font-size: 13px;
  font-weight: 600;
}

.refresh-btn {
  margin-left: auto;
}

.chart-controls {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.36rem;
}

.insight-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.45rem;
  margin-bottom: 0.5rem;
}

.insight-card {
  --tone: var(--ui-accent);
  --meter: 50%;
  position: relative;
  overflow: hidden;
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: 10px;
  background: linear-gradient(160deg, rgba(24, 38, 57, 0.7), rgba(12, 21, 36, 0.85));
  padding: 0.46rem 0.52rem;
  display: grid;
  gap: 0.12rem;
  transition: transform 0.24s ease, box-shadow 0.24s ease, border-color 0.24s ease;
}

.insight-card::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(120deg, transparent 0%, color-mix(in oklab, var(--tone) 14%, transparent) 50%, transparent 100%);
  opacity: 0.45;
}

.insight-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in oklab, var(--tone) 50%, var(--ui-border) 50%);
  box-shadow: 0 10px 20px color-mix(in oklab, var(--tone) 22%, transparent);
}

.insight-card.rise {
  --tone: var(--ui-rise);
}

.insight-card.fall {
  --tone: var(--ui-fall);
}

.insight-card.accent {
  --tone: var(--ui-accent);
}

.insight-card.neutral {
  --tone: color-mix(in oklab, var(--ui-text-muted) 70%, var(--ui-accent) 30%);
}

.insight-card.theme-light {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.95), rgba(238, 246, 255, 0.9));
}

.insight-label {
  color: var(--ui-text-muted);
  font-size: 0.66rem;
  letter-spacing: 0.06em;
}

.insight-card strong {
  font-size: 0.86rem;
  color: var(--ui-text);
}

.insight-value {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--tone);
}

.insight-sub {
  font-size: 0.72rem;
  color: var(--ui-text-muted);
}

.insight-meter {
  margin-top: 0.06rem;
  height: 4px;
  border-radius: 99px;
  background: color-mix(in oklab, var(--ui-panel-bg-soft) 80%, var(--ui-border) 20%);
  overflow: hidden;
}

.insight-meter i {
  display: block;
  height: 100%;
  width: var(--meter);
  background: linear-gradient(90deg, color-mix(in oklab, var(--tone) 76%, white), var(--tone));
  animation: meter-breathe 1.8s ease-in-out infinite;
}

.insight-stagger-move {
  transition: transform 0.26s ease;
}

.analytics-grid {
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  gap: 0.5rem;
}

.chart-panel {
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: 10px;
  background: var(--ui-panel-bg-soft);
  padding: 0.45rem;
}

.chart-title {
  color: var(--ui-text-muted);
  font-size: 0.72rem;
  margin-bottom: 0.35rem;
  letter-spacing: 0.04em;
}

.chart-box {
  width: 100%;
  height: 292px;
}

.chart-mini-panel {
  min-height: 210px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  position: relative;
  overflow: hidden;
}

.chart-mini-panel::before {
  content: "";
  position: absolute;
  width: 180px;
  height: 180px;
  right: -56px;
  top: -72px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(88, 166, 255, 0.2), transparent 70%);
  pointer-events: none;
}

.mini-panel-shell {
  width: 100%;
  display: grid;
  justify-items: center;
  gap: 0.45rem;
  position: relative;
  z-index: 1;
}

.panel-title-left {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  margin-bottom: 0.22rem;
  position: relative;
  z-index: 1;
}

.mini-title {
  display: inline-flex;
  align-items: center;
  gap: 0.34rem;
  font-size: 0.78rem;
  color: var(--ui-text-muted);
  letter-spacing: 0.04em;
}

.mini-subtitle {
  margin: 0;
  font-size: 0.7rem;
  color: var(--ui-text-muted);
}

.mini-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.45rem;
  justify-content: center;
}

.mini-chip {
  font-size: 0.66rem;
  color: var(--ui-text-muted);
  padding: 0.12rem 0.42rem;
  border-radius: 999px;
  border: 1px solid rgba(118, 144, 181, 0.28);
  background: color-mix(in oklab, var(--ui-panel-bg-soft) 80%, transparent);
}

.pulse-wrap {
  display: grid;
  gap: 0.65rem;
  margin-top: 0.2rem;
  width: 100%;
  max-width: 460px;
  margin-inline: auto;
}

.pulse-track {
  display: flex;
  width: 100%;
  height: 30px;
  border-radius: 999px;
  overflow: hidden;
  background: color-mix(in oklab, var(--ui-panel-bg-soft) 86%, transparent);
  border: 1px solid rgba(118, 144, 181, 0.22);
}

.pulse-segment {
  height: 100%;
  min-width: 8px;
  position: relative;
}

.pulse-segment::after {
  content: "";
  position: absolute;
  inset: 0;
  opacity: 0.28;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.5), transparent);
  animation: pulse-flow 2.4s linear infinite;
}

.pulse-up {
  background: linear-gradient(120deg, color-mix(in oklab, var(--ui-rise) 82%, black), var(--ui-rise));
}

.pulse-flat {
  background: linear-gradient(120deg, color-mix(in oklab, var(--ui-accent) 78%, black), var(--ui-accent));
}

.pulse-down {
  background: linear-gradient(120deg, color-mix(in oklab, var(--ui-fall) 82%, black), var(--ui-fall));
}

.pulse-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem 0.8rem;
  justify-content: center;
}

.pulse-item {
  font-size: 0.72rem;
  color: var(--ui-text-muted);
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
}

.pulse-item i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  display: inline-block;
}

.capsule-grid {
  margin-top: 0.08rem;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  width: 100%;
  max-width: 460px;
  margin-inline: auto;
}

.capsule-meta {
  display: flex;
  gap: 0.45rem;
  flex-wrap: wrap;
  justify-content: center;
}

.mini-stat {
  font-size: 0.66rem;
  color: var(--ui-text-muted);
  padding: 0.12rem 0.42rem;
  border-radius: 999px;
  border: 1px solid rgba(118, 144, 181, 0.28);
  background: color-mix(in oklab, var(--ui-panel-bg-soft) 80%, transparent);
}

.capsule-item {
  --capsule-scale: 0.5;
  position: relative;
  border-radius: 12px;
  border: 1px solid rgba(118, 144, 181, 0.24);
  padding: 0.48rem 0.44rem;
  min-height: 92px;
  display: grid;
  align-content: space-between;
  justify-items: center;
  text-align: center;
  transform: scale(calc(0.92 + var(--capsule-scale) * 0.12));
  transition: transform 0.22s ease, box-shadow 0.22s ease;
}

.capsule-icon {
  font-size: 0.86rem;
  color: color-mix(in oklab, var(--ui-text) 90%, transparent);
}

.capsule-item:hover {
  transform: scale(calc(0.94 + var(--capsule-scale) * 0.13)) translateY(-1px);
}

.capsule-open {
  background: linear-gradient(160deg, rgba(35, 166, 142, 0.2), rgba(26, 124, 106, 0.38));
  box-shadow: 0 10px 18px rgba(35, 166, 142, 0.16);
}

.capsule-upcoming {
  background: linear-gradient(160deg, rgba(89, 171, 255, 0.2), rgba(46, 113, 214, 0.38));
  box-shadow: 0 10px 18px rgba(89, 171, 255, 0.16);
}

.capsule-closed {
  background: linear-gradient(160deg, rgba(128, 145, 170, 0.16), rgba(86, 100, 123, 0.3));
  box-shadow: 0 10px 18px rgba(80, 98, 122, 0.12);
}

.capsule-label {
  color: var(--ui-text-muted);
  font-size: 0.72rem;
}

.capsule-value {
  color: var(--ui-text);
  font-size: 1.26rem;
  line-height: 1;
}

@keyframes pulse-flow {
  0% {
    transform: translateX(-120%);
  }
  100% {
    transform: translateX(120%);
  }
}

.focus-panel {
  grid-column: 1 / -1;
  border: 1px solid color-mix(in oklab, var(--ui-accent) 30%, var(--ui-border) 70%);
  border-radius: 10px;
  padding: 0.45rem 0.52rem;
  background: linear-gradient(
    160deg,
    color-mix(in oklab, var(--ui-panel-bg-soft) 84%, var(--ui-accent) 16%),
    color-mix(in oklab, var(--ui-panel-bg-soft) 92%, transparent)
  );
}

.focus-title {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  color: var(--ui-text-muted);
  font-size: 0.7rem;
}

.focus-name {
  margin-top: 0.15rem;
  color: var(--ui-text);
  font-size: 0.9rem;
  font-weight: 700;
}

.focus-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
  margin-top: 0.24rem;
  color: var(--ui-text-muted);
  font-size: 0.73rem;
}

.settings-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
}

.setting-item {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: 7px;
  padding: 7px 8px;
  background: var(--ui-panel-bg-soft);
}

.setting-item .label {
  flex: 1;
  font-size: 12px;
  color: var(--ui-text);
}

.sort-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.sort-btn {
  min-width: auto;
  padding: 4px 6px;
}

.modules {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.55rem;
}

.module-overview {
  grid-column: auto;
}

.module-pagination {
  margin-top: 0.45rem;
  display: flex;
  justify-content: flex-end;
}

/* `module-pagination` is applied on the pagination root element */
.module-pagination {
  --el-pagination-button-bg-color: color-mix(in oklab, var(--ui-panel-bg-soft) 86%, transparent);
  --el-pagination-button-color: var(--ui-text);
  --el-pagination-hover-color: var(--ui-accent);
  --el-pagination-bg-color: transparent;
  --el-pagination-text-color: var(--ui-text-muted);
  --el-pagination-border-radius: 8px;
}

.module-pagination :deep(.el-pagination button),
.module-pagination :deep(.el-pagination .el-pager li) {
  border: 1px solid rgba(118, 144, 181, 0.24);
  background: color-mix(in oklab, var(--ui-panel-bg-soft) 86%, transparent);
  color: var(--ui-text);
}

.module-pagination :deep(.el-pagination__total) {
  color: var(--ui-text-muted);
}

.module-pagination :deep(.el-pagination button:disabled) {
  opacity: 0.55;
  border-color: rgba(118, 144, 181, 0.18);
}

.module-pagination :deep(.el-pagination button:disabled),
.module-pagination :deep(.el-pagination .el-pager li.is-disabled) {
  color: color-mix(in oklab, var(--ui-text-muted) 75%, transparent);
}

.module-pagination :deep(.el-pagination .el-pager li:hover) {
  border-color: color-mix(in oklab, var(--ui-accent) 40%, rgba(118, 144, 181, 0.24));
}

.module-pagination :deep(.el-pagination .el-pager li.is-active) {
  color: var(--ui-text);
  border-color: color-mix(in oklab, var(--ui-accent) 55%, rgba(118, 144, 181, 0.24));
  background: linear-gradient(
    160deg,
    color-mix(in oklab, var(--ui-accent) 28%, var(--ui-panel-bg-soft)),
    color-mix(in oklab, var(--ui-panel-bg-soft) 92%, transparent)
  );
}

.up {
  color: var(--ui-rise);
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.down {
  color: var(--ui-fall);
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.empty {
  color: var(--ui-text-muted);
  font-size: 12px;
  margin: 0;
}

:deep(.el-switch__core) {
  border-color: rgba(118, 144, 181, 0.45);
  background: rgba(35, 51, 74, 0.8);
}

:deep(.el-switch.is-checked .el-switch__core) {
  border-color: color-mix(in oklab, var(--ui-accent) 56%, transparent);
  background: color-mix(in oklab, var(--ui-accent) 42%, rgba(35, 51, 74, 0.8));
}

:deep(.el-card) {
  --el-card-bg-color: transparent;
}

:deep(.el-card__header) {
  border-bottom-color: rgba(118, 144, 181, 0.24);
}

:deep(.el-table),
:deep(.el-table__expanded-cell),
:deep(.el-table th.el-table__cell),
:deep(.el-table tr) {
  background: transparent;
  color: var(--ui-text);
}

:deep(.el-table td.el-table__cell),
:deep(.el-table th.el-table__cell.is-leaf) {
  border-bottom-color: rgba(118, 144, 181, 0.24);
}

:deep(.el-table--striped .el-table__body tr.el-table__row--striped td.el-table__cell) {
  background: var(--ui-table-stripe);
}

:deep(.el-timeline-item__node) {
  background-color: var(--ui-accent);
}

@media (max-width: 1180px) {
  .analytics-grid {
    grid-template-columns: 1fr;
  }

  .insight-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 980px) {
  .modules {
    grid-template-columns: 1fr;
  }
}

@keyframes meter-breathe {
  0%,
  100% {
    filter: brightness(1);
  }
  50% {
    filter: brightness(1.16);
  }
}
</style>

