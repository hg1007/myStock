<script setup lang="ts">
import type { IpoItem } from "../../services/iposApi";
import UiProCard from "../../ui-ux-pro-max/UiProCard.vue";

defineProps<{ item: IpoItem }>();

const statusLabel: Record<string, string> = {
  upcoming: "即将申购",
  open: "申购中",
  closed: "已结束",
};
</script>

<template>
  <UiProCard>
    <div class="ipo-row" @click="$emit('click')">
      <div class="head">
        <span class="name">{{ item.name }}</span>
        <span :class="['status', item.status]">{{ statusLabel[item.status] ?? item.status }}</span>
      </div>
      <div class="meta">
        <span>{{ item.symbol }}</span>
        <span v-if="item.industry">{{ item.industry }}</span>
        <span>申购 {{ item.applyStartDate.slice(0, 10) }} ~ {{ item.applyEndDate.slice(0, 10) }}</span>
      </div>
    </div>
  </UiProCard>
</template>

<style scoped>
.ipo-row {
  cursor: pointer;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
  margin-bottom: 0.35rem;
}

.name {
  font-size: 0.88rem;
  font-weight: 600;
}

.status {
  padding: 0.12rem 0.36rem;
  border-radius: 5px;
  font-size: 0.66rem;
  letter-spacing: 0.04em;
}

.status.upcoming {
  color: #9fd4ff;
  background: rgba(90, 160, 255, 0.2);
}

.status.open {
  color: #ffd98f;
  background: rgba(255, 190, 87, 0.2);
}

.status.closed {
  color: var(--ui-text-muted);
  background: rgba(148, 171, 207, 0.18);
}

.meta {
  font-size: 0.72rem;
  color: var(--ui-text-muted);
  display: flex;
  flex-wrap: wrap;
  gap: 0.32rem 0.62rem;
  font-family: "Roboto Mono", monospace;
}
</style>

