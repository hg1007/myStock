<script setup lang="ts">
import type { HotStockItem } from "../../services/hotStocksApi";
import UiProCard from "../../ui-ux-pro-max/UiProCard.vue";
import WatchButton from "../WatchButton.vue";

defineProps<{ item: HotStockItem }>();
</script>

<template>
  <UiProCard>
    <div class="row">
      <div class="col-left">
        <div class="title">
          <router-link class="name-link" :to="`/stocks/${item.symbol}`">{{ item.name }}</router-link>
          <span class="symbol">{{ item.symbol }}</span>
        </div>
        <div class="metrics">
          <span class="price">¥{{ item.price.toFixed(2) }}</span>
          <span :class="['change', item.changePercent >= 0 ? 'up' : 'down']">
            {{ item.changePercent >= 0 ? '+' : '' }}{{ item.changePercent.toFixed(2) }}%
          </span>
        </div>
      </div>

      <div class="col-right">
        <span class="turnover">成交额 {{ (item.turnover / 1e8).toFixed(2) }} 亿</span>
        <WatchButton :symbol="item.symbol" target-type="stock" />
      </div>
    </div>
  </UiProCard>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.62rem;
}

.col-left {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
}

.col-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.32rem;
}

.title {
  display: flex;
  align-items: baseline;
  gap: 0.42rem;
}

.name {
  max-width: 13ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.92rem;
  font-weight: 600;
}

.name-link {
  max-width: 13ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--ui-text);
}

.name-link:hover {
  color: var(--ui-accent);
}

.symbol {
  font-size: 0.73rem;
  color: var(--ui-text-muted);
  font-family: "Roboto Mono", monospace;
}

.metrics {
  display: flex;
  align-items: baseline;
  gap: 0.55rem;
}

.price {
  font-family: "Roboto Mono", monospace;
  font-weight: 500;
  font-size: 0.86rem;
}

.change {
  font-size: 0.78rem;
  font-family: "Roboto Mono", monospace;
}

.change.up {
  color: var(--ui-rise);
}

.change.down {
  color: var(--ui-fall);
}

.turnover {
  font-size: 0.68rem;
  color: var(--ui-text-muted);
}

@media (max-width: 520px) {
  .row {
    align-items: flex-start;
  }

  .col-right {
    align-items: flex-start;
  }
}
</style>

