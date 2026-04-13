<script setup lang="ts">
import type { IpoItem } from "../../services/iposApi";
import UiProCard from "../../ui-ux-pro-max/UiProCard.vue";
import WatchButton from "../WatchButton.vue";

defineProps<{ item: IpoItem | null }>();
defineEmits<{ (e: "close"): void }>();

const statusLabel: Record<string, string> = {
  upcoming: "即将申购",
  open: "申购中",
  closed: "已结束",
};

function formatBeijing(value: string): string {
  return new Date(value).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
  });
}
</script>

<template>
  <div v-if="item" class="ipo-detail-overlay" @click.self="$emit('close')">
    <div class="ipo-detail">
      <div class="detail-head">
        <h2>{{ item.name }}</h2>
        <div class="head-actions">
          <WatchButton :symbol="item.symbol" target-type="ipo" />
          <el-button plain class="close-btn" @click="$emit('close')">关闭</el-button>
        </div>
      </div>

      <UiProCard>
        <dl class="detail-dl">
          <dt>股票代码</dt><dd>{{ item.symbol }}</dd>
          <dt>市场/板块</dt><dd>{{ item.market }}</dd>
          <dt>行业</dt><dd>{{ item.industry ?? "--" }}</dd>
          <dt>状态</dt><dd :class="['status', item.status]">{{ statusLabel[item.status] }}</dd>
          <dt>申购时间（北京时间）</dt>
          <dd>{{ formatBeijing(item.applyStartDate) }} ~ {{ formatBeijing(item.applyEndDate) }}</dd>
          <dt>发行价格</dt>
          <dd v-if="item.issuePrice">{{ item.issuePrice }} 元</dd>
          <dd v-else-if="item.issuePriceRange">{{ item.issuePriceRange.min }} ~ {{ item.issuePriceRange.max }} 元</dd>
          <dd v-else>--</dd>
          <dt>发行市盈率</dt><dd>{{ item.peRatio ?? "--" }}</dd>
          <dt>发行规模</dt><dd>{{ item.issueSize != null ? item.issueSize.toLocaleString() : "--" }}</dd>
        </dl>
      </UiProCard>
    </div>
  </div>
</template>

<style scoped>
.ipo-detail-overlay {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(4, 8, 16, 0.75);
  backdrop-filter: blur(6px);
}

.ipo-detail {
  width: min(620px, 100%);
  border-radius: var(--ui-radius);
  border: 1px solid rgba(123, 151, 192, 0.32);
  background: var(--ui-surface-strong);
  box-shadow: var(--ui-shadow);
  padding: 0.78rem;
}

.detail-head {
  margin-bottom: 0.8rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.detail-head h2 {
  margin: 0;
  font-size: 1rem;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.close-btn {
  border-radius: 7px;
}

.detail-dl {
  margin: 0;
  display: grid;
  grid-template-columns: 8rem 1fr;
  gap: 0.35rem 0.7rem;
}

.detail-dl dt {
  color: var(--ui-text-muted);
  font-size: 0.74rem;
}

.detail-dl dd {
  margin: 0;
  color: var(--ui-text);
  font-family: "Roboto Mono", monospace;
  font-size: 0.76rem;
}

.status.upcoming {
  color: #9fd4ff;
}

.status.open {
  color: #ffd98f;
}

.status.closed {
  color: var(--ui-text-muted);
}

@media (max-width: 640px) {
  .detail-dl {
    grid-template-columns: 1fr;
    gap: 0.18rem;
  }

  .detail-dl dt {
    margin-top: 0.35rem;
  }
}
</style>

