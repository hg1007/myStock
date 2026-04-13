<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import UiProLayout from "../ui-ux-pro-max/UiProLayout.vue";
import { useWatchStore } from "../store/watch";
import { fetchHotStocks, fetchStockDetail } from "../services/hotStocksApi";
import { fetchIpos } from "../services/iposApi";
import type { WatchItem } from "../services/watchApi";

interface StockMeta {
  name: string;
  market: string;
  price?: number;
  changePercent?: number;
}

interface IpoMeta {
  name: string;
  market: string;
  issuePrice?: number | null;
}

const store = useWatchStore();
const pageLoading = ref(true);
const creating = ref(false);
const movingKey = ref<string | null>(null);
const quotesLoading = ref(false);
const cleanupLoading = ref(false);
const newGroupName = ref("");
const error = ref<string | null>(null);
const cleanupMessage = ref<string | null>(null);
const stockMetaMap = ref<Record<string, StockMeta>>({});
const ipoMetaMap = ref<Record<string, IpoMeta>>({});
const dragOverGroup = ref<string | null>(null);
const draggingKey = ref<string | null>(null);
const draggingItem = ref<{ symbol: string; type: "stock" | "ipo"; fromGroup: string } | null>(null);
let hintTimer: number | null = null;

const groupsWithItems = computed(() => {
  const map = store.groupedWatches;
  return store.groups.map((g) => ({
    ...g,
    items: map.get(g.name) ?? [],
  }));
});

const stats = computed(() => {
  const total = store.list.length;
  const stockCount = store.list.filter((i) => i.targetType === "stock").length;
  const ipoCount = total - stockCount;
  return { total, stockCount, ipoCount };
});

function watchKey(symbol: string, type: "stock" | "ipo"): string {
  return `${symbol}__${type}`;
}

function displayName(symbol: string, type: "stock" | "ipo"): string {
  if (type === "stock") return stockMetaMap.value[symbol]?.name ?? symbol;
  return ipoMetaMap.value[symbol]?.name ?? symbol;
}

function displayMarket(symbol: string, type: "stock" | "ipo"): string {
  if (type === "stock") return stockMetaMap.value[symbol]?.market ?? "--";
  return ipoMetaMap.value[symbol]?.market ?? "--";
}

function displayPrice(symbol: string, type: "stock" | "ipo"): string {
  if (type === "stock") {
    const price = stockMetaMap.value[symbol]?.price;
    return typeof price === "number" ? price.toFixed(2) : "--";
  }
  const issuePrice = ipoMetaMap.value[symbol]?.issuePrice;
  return typeof issuePrice === "number" ? issuePrice.toFixed(2) : "--";
}

function displayChange(symbol: string): number | null {
  const value = stockMetaMap.value[symbol]?.changePercent;
  return typeof value === "number" ? value : null;
}

function hasValidPrice(item: WatchItem): boolean {
  if (item.targetType === "stock") {
    const p = stockMetaMap.value[item.targetSymbol]?.price;
    return typeof p === "number" && Number.isFinite(p) && p > 0;
  }
  const p = ipoMetaMap.value[item.targetSymbol]?.issuePrice;
  return typeof p === "number" && Number.isFinite(p) && p > 0;
}

function clearHintTimer() {
  if (hintTimer !== null) {
    window.clearTimeout(hintTimer);
    hintTimer = null;
  }
}

function showSuccess(message: string) {
  clearHintTimer();
  cleanupMessage.value = message;
  error.value = null;
  hintTimer = window.setTimeout(() => {
    cleanupMessage.value = null;
    hintTimer = null;
  }, 2000);
}

function showError(message: string) {
  clearHintTimer();
  error.value = message;
  cleanupMessage.value = null;
  hintTimer = window.setTimeout(() => {
    error.value = null;
    hintTimer = null;
  }, 2000);
}

async function loadNameAndQuotes() {
  quotesLoading.value = true;
  try {
    const [stocksResult, iposResult] = await Promise.allSettled([fetchHotStocks("turnover"), fetchIpos()]);

    const stockMap: Record<string, StockMeta> = {};
    if (stocksResult.status === "fulfilled") {
      for (const s of stocksResult.value.data) {
        stockMap[s.symbol] = {
          name: s.name,
          market: s.market,
          price: s.price,
          changePercent: s.changePercent,
        };
      }
    }

    const ipoMap: Record<string, IpoMeta> = {};
    if (iposResult.status === "fulfilled") {
      for (const i of iposResult.value.data) {
        ipoMap[i.symbol] = {
          name: i.name,
          market: i.market,
          issuePrice: i.issuePrice ?? null,
        };
      }
    }

    const stockSymbols = [...new Set(store.list.filter((w) => w.targetType === "stock").map((w) => w.targetSymbol))];
    const missingSymbols = stockSymbols.filter((symbol) => !stockMap[symbol]);

    if (missingSymbols.length) {
      const details = await Promise.allSettled(missingSymbols.map((symbol) => fetchStockDetail(symbol)));
      for (const [i, result] of details.entries()) {
        const symbol = missingSymbols[i];
        if (!symbol || !result) continue;
        if (result.status === "fulfilled" && result.value.latest) {
          const latest = result.value.latest;
          stockMap[symbol] = {
            name: latest.name,
            market: latest.market,
            price: latest.price,
            changePercent: latest.changePercent,
          };
        }
      }
    }

    stockMetaMap.value = stockMap;
    ipoMetaMap.value = ipoMap;
  } finally {
    quotesLoading.value = false;
  }
}

async function init() {
  pageLoading.value = true;
  clearHintTimer();
  error.value = null;
  cleanupMessage.value = null;
  try {
    await Promise.all([store.loadWatchGroups(), store.loadWatches()]);
    await loadNameAndQuotes();
  } catch (e) {
    showError(e instanceof Error ? e.message : "加载失败");
  } finally {
    pageLoading.value = false;
  }
}

async function createGroup() {
  const name = newGroupName.value.trim();
  if (!name) return;
  creating.value = true;
  clearHintTimer();
  error.value = null;
  cleanupMessage.value = null;
  try {
    await store.createGroup(name);
    newGroupName.value = "";
    showSuccess("分组创建成功");
  } catch (e) {
    showError(e instanceof Error ? e.message : "创建失败");
  } finally {
    creating.value = false;
  }
}

async function moveGroup(symbol: string, type: "stock" | "ipo", groupName: string) {
  const key = watchKey(symbol, type);
  movingKey.value = key;
  clearHintTimer();
  error.value = null;
  cleanupMessage.value = null;
  try {
    await store.moveToGroup(symbol, type, groupName);
    showSuccess(`已移动到「${groupName}」`);
  } catch (e) {
    showError(e instanceof Error ? e.message : "移动失败");
  } finally {
    movingKey.value = null;
  }
}

function onDragStart(item: WatchItem) {
  const fromGroup = item.groupName ?? "默认分组";
  draggingItem.value = { symbol: item.targetSymbol, type: item.targetType, fromGroup };
  draggingKey.value = watchKey(item.targetSymbol, item.targetType);
}

function onDragEnd() {
  draggingItem.value = null;
  draggingKey.value = null;
  dragOverGroup.value = null;
}

function onGroupDragOver(groupName: string, event: DragEvent) {
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "move";
  }
  dragOverGroup.value = groupName;
}

async function onGroupDrop(groupName: string) {
  if (!draggingItem.value) return;
  const item = draggingItem.value;
  if (item.fromGroup === groupName) {
    onDragEnd();
    return;
  }
  await moveGroup(item.symbol, item.type, groupName);
  onDragEnd();
}

async function cleanupNoPriceItems() {
  cleanupLoading.value = true;
  clearHintTimer();
  error.value = null;
  cleanupMessage.value = null;
  try {
    if (!Object.keys(stockMetaMap.value).length && !Object.keys(ipoMetaMap.value).length) {
      await loadNameAndQuotes();
    }

    const targets = store.list.filter((item) => !hasValidPrice(item));
    if (targets.length === 0) {
      showSuccess("没有需要清理的无价格数据");
      return;
    }

    for (const item of targets) {
      await store.removeWatch(item.targetSymbol, item.targetType);
    }
    await Promise.all([store.loadWatches(), store.loadWatchGroups()]);
    await loadNameAndQuotes();
    showSuccess(`已清理 ${targets.length} 条无价格数据`);
  } catch (e) {
    showError(e instanceof Error ? e.message : "清理失败");
  } finally {
    cleanupLoading.value = false;
  }
}

onMounted(() => {
  init();
});

onUnmounted(() => {
  clearHintTimer();
});
</script>

<template>
  <UiProLayout title="自选分组">
    <section v-loading="pageLoading" class="watch-groups-page">
      <div class="overview">
        <el-statistic title="关注总数" :value="stats.total" />
        <el-statistic title="股票" :value="stats.stockCount" />
        <el-statistic title="新股" :value="stats.ipoCount" />
      </div>

      <div class="toolbar">
        <div class="create-group">
          <el-input
            v-model="newGroupName"
            placeholder="输入新分组名称"
            maxlength="20"
            @keyup.enter="createGroup"
          />
          <el-button type="primary" :loading="creating" :disabled="!newGroupName.trim()" @click="createGroup">新建分组</el-button>
        </div>
        <div class="toolbar-actions">
          <el-button plain :loading="quotesLoading" @click="init">刷新行情</el-button>
          <el-button type="danger" plain :loading="cleanupLoading" @click="cleanupNoPriceItems">清理无价格</el-button>
        </div>
      </div>

      <div class="hint-row">
        <span class="hint-text">拖拽卡片到目标分组即可迁移</span>
        <transition name="hint-fade">
          <span v-if="cleanupMessage" class="hint-success">{{ cleanupMessage }}</span>
        </transition>
        <transition name="hint-fade">
          <span v-if="error" class="hint-error">{{ error }}</span>
        </transition>
      </div>

      <div v-if="groupsWithItems.length === 0" class="empty">暂无分组</div>
      <div v-else class="groups-grid">
        <el-card
          v-for="group in groupsWithItems"
          :key="group.name"
          shadow="never"
          class="group-card"
          :class="{ 'drop-active': dragOverGroup === group.name }"
          @dragover="onGroupDragOver(group.name, $event)"
          @drop="onGroupDrop(group.name)"
          @dragleave="dragOverGroup = null"
        >
          <template #header>
            <div class="group-head">
              <h2>{{ group.name }}</h2>
              <el-tag size="small" type="info">{{ group.items.length }} 项</el-tag>
            </div>
          </template>

          <ul v-if="group.items.length" class="item-list">
            <li
              v-for="item in group.items"
              :key="watchKey(item.targetSymbol, item.targetType)"
              class="item-row"
              :class="{ dragging: draggingKey === watchKey(item.targetSymbol, item.targetType), moving: movingKey === watchKey(item.targetSymbol, item.targetType) }"
              draggable="true"
              @dragstart="onDragStart(item)"
              @dragend="onDragEnd"
            >
              <div class="drag-handle" title="拖拽迁移">⋮⋮</div>

              <div class="left">
                <strong>{{ displayName(item.targetSymbol, item.targetType) }}</strong>
                <span>{{ item.targetSymbol }} · {{ displayMarket(item.targetSymbol, item.targetType) }} · {{ item.targetType === 'stock' ? '股票' : '新股' }}</span>
              </div>

              <div class="price-box">
                <span class="price-label">{{ item.targetType === 'stock' ? '现价' : '发行价' }}</span>
                <strong>{{ displayPrice(item.targetSymbol, item.targetType) }}</strong>
                <span
                  v-if="item.targetType === 'stock' && displayChange(item.targetSymbol) !== null"
                  :class="['change', (displayChange(item.targetSymbol) ?? 0) >= 0 ? 'up' : 'down']"
                >
                  {{ (displayChange(item.targetSymbol) ?? 0) >= 0 ? '+' : '' }}{{ (displayChange(item.targetSymbol) ?? 0).toFixed(2) }}%
                </span>
              </div>
            </li>
          </ul>
          <p v-else class="empty-in-group">拖拽标的到此分组</p>
        </el-card>
      </div>
    </section>
  </UiProLayout>
</template>

<style scoped>
.watch-groups-page {
  display: flex;
  flex-direction: column;
  gap: 0.58rem;
  border: 1px solid rgba(123, 150, 187, 0.26);
  background: var(--ui-panel-bg);
  border-radius: var(--ui-radius);
  padding: 0.72rem;
}

.overview {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.44rem;
}

.overview :deep(.el-statistic) {
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: 8px;
  padding: 0.45rem 0.5rem;
  background: color-mix(in oklab, var(--ui-panel-bg-soft) 85%, transparent);
}

.toolbar {
  display: flex;
  justify-content: space-between;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.toolbar-actions {
  display: flex;
  gap: 0.45rem;
}

.hint-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  padding: 0.36rem 0.46rem;
  border: 1px solid rgba(118, 144, 181, 0.2);
  border-radius: 8px;
  background: color-mix(in oklab, var(--ui-panel-bg-soft) 70%, transparent);
}

.hint-text {
  font-size: 0.7rem;
  color: var(--ui-text-muted);
}

.hint-success,
.hint-error {
  font-size: 0.68rem;
  padding: 0.12rem 0.42rem;
  border-radius: 999px;
}

.hint-success {
  color: #6ad0a5;
  background: rgba(56, 161, 105, 0.16);
  border: 1px solid rgba(56, 161, 105, 0.28);
}

.hint-error {
  color: #ff9f9f;
  background: rgba(214, 68, 68, 0.16);
  border: 1px solid rgba(214, 68, 68, 0.3);
}

.hint-fade-enter-active,
.hint-fade-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.hint-fade-enter-from,
.hint-fade-leave-to {
  opacity: 0;
  transform: translateY(-2px);
}

.create-group {
  display: flex;
  gap: 0.45rem;
}

.create-group :deep(.el-input) {
  width: 14rem;
}

.empty {
  margin: 0;
  padding: 0.84rem;
  border: 1px dashed rgba(121, 151, 192, 0.34);
  border-radius: var(--ui-radius-sm);
  color: var(--ui-text-muted);
}

.groups-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
  gap: 0.5rem;
}

.group-card {
  border-color: rgba(118, 144, 181, 0.24);
  background: color-mix(in oklab, var(--ui-panel-bg) 85%, transparent);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.group-card.drop-active {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 2px color-mix(in oklab, var(--el-color-primary) 26%, transparent);
}

.group-card :deep(.el-card__header) {
  padding: 0.56rem 0.62rem;
  border-bottom-color: rgba(118, 144, 181, 0.24);
}

.group-card :deep(.el-card__body) {
  padding: 0.56rem 0.62rem;
}

.group-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.group-head h2 {
  margin: 0;
  font-size: 0.85rem;
}

.item-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.34rem;
}

.item-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: 8px;
  padding: 0.4rem 0.45rem;
  cursor: grab;
}

.item-row.dragging {
  opacity: 0.55;
}

.item-row.moving {
  border-color: var(--el-color-primary);
}

.drag-handle {
  color: var(--ui-text-muted);
  font-size: 0.72rem;
  letter-spacing: -0.08em;
  user-select: none;
}

.left {
  display: flex;
  flex-direction: column;
  gap: 0.14rem;
  min-width: 0;
}

.left strong {
  font-size: 0.8rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.left span {
  font-size: 0.68rem;
  color: var(--ui-text-muted);
}

.price-box {
  min-width: 86px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.08rem;
}

.price-label {
  font-size: 0.62rem;
  color: var(--ui-text-muted);
}

.price-box strong {
  font-size: 0.8rem;
  line-height: 1;
}

.change {
  font-size: 0.66rem;
  font-weight: 600;
}

.up {
  color: var(--ui-rise);
}

.down {
  color: var(--ui-fall);
}

.empty-in-group {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.72rem;
}

@media (max-width: 860px) {
  .overview {
    grid-template-columns: 1fr;
  }

  .groups-grid {
    grid-template-columns: 1fr;
  }

  .item-row {
    grid-template-columns: auto 1fr;
    gap: 0.28rem;
  }

  .price-box {
    grid-column: 1 / -1;
    align-items: flex-start;
    min-width: 0;
    padding-left: 1.1rem;
  }
}

@media (max-width: 620px) {
  .create-group {
    width: 100%;
    flex-wrap: wrap;
  }

  .create-group :deep(.el-input) {
    width: 100%;
  }

  .toolbar-actions {
    width: 100%;
  }

  .toolbar-actions .el-button {
    flex: 1;
  }
}
</style>
