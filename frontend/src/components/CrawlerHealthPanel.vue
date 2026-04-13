<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { fetchCrawlerHealth, type CrawlerHealthItem } from "../services/crawlersApi";

const loading = ref(true);
const error = ref<string | null>(null);
const updatedAt = ref<string | null>(null);
const items = ref<CrawlerHealthItem[]>([]);

function formatTime(iso: string | null): string {
  if (!iso) return "--";
  return new Date(iso).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

async function loadHealth() {
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchCrawlerHealth();
    items.value = res.items;
    updatedAt.value = res.updatedAt;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  loadHealth();
  window.addEventListener("crawlers-done", loadHealth);
});

onUnmounted(() => {
  window.removeEventListener("crawlers-done", loadHealth);
});
</script>

<template>
  <section class="crawler-health">
    <header class="head">
      <span class="title">抓取健康</span>
      <span class="time" v-if="updatedAt">刷新于 {{ formatTime(updatedAt) }}</span>
    </header>

    <div v-if="loading" class="state">加载中...</div>
    <div v-else-if="error" class="state error">{{ error }}</div>

    <ul v-else class="grid">
      <li v-for="item in items" :key="item.name" class="cell">
        <div class="cell-head">
          <span>{{ item.label }}</span>
          <span :class="['badge', item.lastStatus === 'ok' ? 'ok' : item.lastStatus === 'error' ? 'err' : 'idle']">
            {{ item.lastStatus === 'ok' ? '正常' : item.lastStatus === 'error' ? '异常' : '未运行' }}
          </span>
        </div>
        <div class="row">最近运行：{{ formatTime(item.lastRunAt) }}</div>
        <div class="row">最近耗时：{{ item.lastDurationMs != null ? `${item.lastDurationMs} ms` : '--' }}</div>
        <div class="row">成功/失败：{{ item.successCount }} / {{ item.failureCount }}</div>
        <div v-if="item.lastError" class="error-msg">{{ item.lastError }}</div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.crawler-health {
  border: 1px solid rgba(123, 150, 187, 0.26);
  background: linear-gradient(170deg, rgba(16, 24, 37, 0.88), rgba(8, 13, 22, 0.95));
  border-radius: var(--ui-radius);
  padding: 0.7rem;
}

.head {
  display: flex;
  justify-content: space-between;
  gap: 0.7rem;
  align-items: baseline;
  margin-bottom: 0.5rem;
}

.title {
  font-size: 0.74rem;
  color: var(--ui-text-muted);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.time {
  font-size: 0.66rem;
  color: var(--ui-text-muted);
}

.state {
  padding: 0.7rem;
  color: var(--ui-text-muted);
  border: 1px dashed rgba(121, 151, 192, 0.34);
  border-radius: var(--ui-radius-sm);
}

.state.error {
  color: #ff8f8f;
}

.grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 0.45rem;
}

.cell {
  margin: 0;
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: var(--ui-radius-sm);
  background: linear-gradient(160deg, rgba(22, 30, 43, 0.8), rgba(11, 16, 25, 0.92));
  padding: 0.56rem;
}

.cell-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.34rem;
  font-size: 0.8rem;
}

.badge {
  font-size: 0.64rem;
  padding: 0.1rem 0.34rem;
  border-radius: 5px;
}

.badge.ok {
  color: #7be4b9;
  background: rgba(36, 191, 134, 0.2);
}

.badge.err {
  color: #ff8f8f;
  background: rgba(255, 90, 90, 0.2);
}

.badge.idle {
  color: var(--ui-text-muted);
  background: rgba(132, 152, 183, 0.2);
}

.row {
  color: var(--ui-text-muted);
  font-size: 0.69rem;
  margin-bottom: 0.16rem;
}

.error-msg {
  color: #ff8f8f;
  font-size: 0.68rem;
  margin-top: 0.24rem;
  word-break: break-word;
}
</style>
