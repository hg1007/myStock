<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import UiProCard from "../ui-ux-pro-max/UiProCard.vue";
import { fetchMarketOverview, type MarketOverviewSnapshot } from "../services/marketApi";
import { runMarketOverviewCrawler } from "../services/crawlersApi";

withDefaults(
  defineProps<{
    showCrawlerActions?: boolean;
    title?: string;
  }>(),
  {
    showCrawlerActions: true,
    title: "市场总览",
  }
);

const snapshot = ref<MarketOverviewSnapshot | null>(null);
const loading = ref(true);
const crawling = ref(false);
const error = ref<string | null>(null);
const crawlMessage = ref<string | null>(null);

function formatBeijing(value: string | null): string {
  if (!value) return "";
  return new Date(value).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
  });
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    snapshot.value = await fetchMarketOverview();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  } finally {
    loading.value = false;
  }
}

async function triggerMarketOverviewCrawl() {
  if (crawling.value) return;
  crawling.value = true;
  crawlMessage.value = null;
  try {
    const res = await runMarketOverviewCrawler();
    if (!res.ok) {
      crawlMessage.value = res.error ?? "市场总览抓取失败";
      return;
    }
    crawlMessage.value = res.message ?? "市场总览抓取完成";
    const detail = {
      at: new Date().toISOString(),
      message: res.message ?? "市场总览抓取完成",
      warning: null,
      module: "marketOverview",
    };
    window.dispatchEvent(new CustomEvent("crawlers-done", { detail }));
    await load();
    setTimeout(() => {
      crawlMessage.value = null;
    }, 5000);
  } finally {
    crawling.value = false;
  }
}

onMounted(() => {
  load();
  window.addEventListener("crawlers-done", load);
});

onUnmounted(() => {
  window.removeEventListener("crawlers-done", load);
});
</script>

<template>
  <section class="market-overview">
    <div class="summary">
      <div class="summary-head">
        <span class="summary-title">{{ title }}</span>
        <span v-if="snapshot" class="time">更新时间（北京时间）：{{ formatBeijing(snapshot.takenAt) }}</span>
      </div>
      <div v-if="showCrawlerActions" class="summary-actions">
        <el-button type="warning" plain size="small" :loading="crawling" @click="triggerMarketOverviewCrawl">
          {{ crawling ? "抓取中..." : "抓取市场总览(全量)" }}
        </el-button>
        <span v-if="crawlMessage" class="crawl-msg">{{ crawlMessage }}</span>
      </div>
    </div>

    <div v-if="loading" class="state">加载中...</div>
    <div v-else-if="error" class="state error">{{ error }}</div>

    <template v-else-if="snapshot">
      <div class="grid">
        <UiProCard>
          <h3 class="card-title">大宗商品</h3>
          <div class="rows">
            <div class="row">
              <span class="label">黄金</span>
              <span v-if="snapshot.commodities.gold" class="value">
                {{ snapshot.commodities.gold.price.toFixed(2) }} {{ snapshot.commodities.gold.unit }}
                <span :class="['change', snapshot.commodities.gold.changePercent >= 0 ? 'up' : 'down']">
                  {{ snapshot.commodities.gold.changePercent >= 0 ? '+' : '' }}{{ snapshot.commodities.gold.changePercent.toFixed(2) }}%
                </span>
              </span>
              <span v-else class="muted">暂无数据</span>
            </div>

            <div class="row">
              <span class="label">白银</span>
              <span v-if="snapshot.commodities.silver" class="value">
                {{ snapshot.commodities.silver.price.toFixed(2) }} {{ snapshot.commodities.silver.unit }}
                <span :class="['change', snapshot.commodities.silver.changePercent >= 0 ? 'up' : 'down']">
                  {{ snapshot.commodities.silver.changePercent >= 0 ? '+' : '' }}{{ snapshot.commodities.silver.changePercent.toFixed(2) }}%
                </span>
              </span>
              <span v-else class="muted">暂无数据</span>
            </div>

            <div class="row">
              <span class="label">原油</span>
              <span v-if="snapshot.commodities.oil" class="value">
                {{ snapshot.commodities.oil.price.toFixed(2) }} {{ snapshot.commodities.oil.unit }}
                <span :class="['change', snapshot.commodities.oil.changePercent >= 0 ? 'up' : 'down']">
                  {{ snapshot.commodities.oil.changePercent >= 0 ? '+' : '' }}{{ snapshot.commodities.oil.changePercent.toFixed(2) }}%
                </span>
              </span>
              <span v-else class="muted">暂无数据</span>
            </div>
          </div>
        </UiProCard>

        <UiProCard>
          <h3 class="card-title">汇率</h3>
          <div class="rows">
            <div class="row">
              <span class="label">USD/CNY</span>
              <span v-if="snapshot.fx.usdCny" class="value">{{ snapshot.fx.usdCny.rate.toFixed(4) }}</span>
              <span v-else class="muted">暂无数据</span>
            </div>
          </div>
        </UiProCard>

        <UiProCard>
          <h3 class="card-title">A 股指数</h3>
          <div class="rows">
            <div v-for="idx in snapshot.indices.cn" :key="idx.symbol" class="row">
              <span class="label">{{ idx.name }}</span>
              <span class="value">
                {{ idx.price.toFixed(2) }}
                <span :class="['change', idx.changePercent >= 0 ? 'up' : 'down']">
                  {{ idx.changePercent >= 0 ? '+' : '' }}{{ idx.changePercent.toFixed(2) }}%
                </span>
              </span>
            </div>
            <div v-if="snapshot.indices.cn.length === 0" class="muted">暂无指数数据</div>
          </div>
        </UiProCard>

        <UiProCard>
          <h3 class="card-title">美股指数</h3>
          <div class="rows">
            <div v-for="idx in snapshot.indices.us" :key="idx.symbol" class="row">
              <span class="label">{{ idx.name }}</span>
              <span class="value">
                {{ idx.price.toFixed(2) }}
                <span :class="['change', idx.changePercent >= 0 ? 'up' : 'down']">
                  {{ idx.changePercent >= 0 ? '+' : '' }}{{ idx.changePercent.toFixed(2) }}%
                </span>
              </span>
            </div>
            <div v-if="snapshot.indices.us.length === 0" class="muted">暂未接入</div>
          </div>
        </UiProCard>
      </div>
    </template>
  </section>
</template>

<style scoped>
.market-overview {
  display: flex;
  flex-direction: column;
  gap: 0.52rem;
  margin-bottom: 0.74rem;
}

.summary {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.8rem;
  flex-wrap: wrap;
}

.summary-head {
  display: inline-flex;
  align-items: baseline;
  gap: 0.8rem;
  flex-wrap: wrap;
}

.summary-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.summary-title {
  font-size: 0.76rem;
  font-weight: 600;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--ui-text-muted);
}

.time {
  font-size: 0.68rem;
  color: var(--ui-text-muted);
  font-family: "Roboto Mono", monospace;
}

.crawl-msg {
  max-width: 16rem;
  font-size: 0.68rem;
  color: var(--ui-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.state {
  padding: 0.74rem;
  border: 1px dashed rgba(121, 151, 192, 0.34);
  border-radius: var(--ui-radius-sm);
  color: var(--ui-text-muted);
  background: rgba(18, 27, 44, 0.56);
}

.state.error {
  color: #ff8f8f;
  border-color: rgba(255, 90, 90, 0.4);
}

.grid {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 0.5rem;
}

.grid :deep(.ui-pro-card:nth-child(1)) {
  grid-column: span 5;
}

.grid :deep(.ui-pro-card:nth-child(2)) {
  grid-column: span 3;
}

.grid :deep(.ui-pro-card:nth-child(3)),
.grid :deep(.ui-pro-card:nth-child(4)) {
  grid-column: span 4;
}

.card-title {
  margin: 0 0 0.45rem;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--ui-text-muted);
}

.rows {
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
}

.row {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.8rem;
}

.label {
  color: var(--ui-text-muted);
}

.value {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  color: var(--ui-text);
  font-family: "Roboto Mono", monospace;
}

.muted {
  color: var(--ui-text-muted);
  font-size: 0.74rem;
}

.change {
  font-size: 0.69rem;
}

.change.up {
  color: var(--ui-rise);
}

.change.down {
  color: var(--ui-fall);
}

@media (max-width: 1060px) {
  .grid :deep(.ui-pro-card:nth-child(1)),
  .grid :deep(.ui-pro-card:nth-child(2)),
  .grid :deep(.ui-pro-card:nth-child(3)),
  .grid :deep(.ui-pro-card:nth-child(4)) {
    grid-column: span 6;
  }
}

@media (max-width: 780px) {
  .grid :deep(.ui-pro-card:nth-child(1)),
  .grid :deep(.ui-pro-card:nth-child(2)),
  .grid :deep(.ui-pro-card:nth-child(3)),
  .grid :deep(.ui-pro-card:nth-child(4)) {
    grid-column: span 12;
  }
}
</style>
