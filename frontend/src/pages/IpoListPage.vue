<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import { fetchIpos, type IpoItem } from "../services/iposApi";
import { runIposCrawler } from "../services/crawlersApi";
import IpoRow from "../components/ipos/IpoRow.vue";
import IpoDetail from "../components/ipos/IpoDetail.vue";
import UiProLayout from "../ui-ux-pro-max/UiProLayout.vue";

const list = ref<IpoItem[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const crawlLoading = ref(false);
const crawlMessage = ref<string | null>(null);
const selected = ref<IpoItem | null>(null);

const open = ref<IpoItem[]>([]);
const closed = ref<IpoItem[]>([]);

function groupByStatus() {
  open.value = list.value.filter((i) => i.status === "open");
  closed.value = list.value.filter((i) => i.status === "closed");
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchIpos();
    list.value = res.data;
    groupByStatus();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  } finally {
    loading.value = false;
  }
}

async function triggerIpoCrawl() {
  if (crawlLoading.value) return;
  crawlLoading.value = true;
  crawlMessage.value = null;
  try {
    const res = await runIposCrawler();
    if (!res.ok) {
      crawlMessage.value = res.error ?? "新股打新抓取失败";
      return;
    }
    crawlMessage.value = res.message ?? "新股打新抓取完成";
    const detail = {
      at: new Date().toISOString(),
      message: res.message ?? "新股打新抓取完成",
      warning: null,
      module: "ipos",
    };
    window.dispatchEvent(new CustomEvent("crawlers-done", { detail }));
    await load();
    setTimeout(() => {
      crawlMessage.value = null;
    }, 5000);
  } finally {
    crawlLoading.value = false;
  }
}

onMounted(() => {
  load();
  window.addEventListener("crawlers-done", load);
});

onUnmounted(() => {
  window.removeEventListener("crawlers-done", load);
});

function onItemClick(item: IpoItem) {
  selected.value = item;
}

function closeDetail() {
  selected.value = null;
}
</script>

<template>
  <UiProLayout title="新股打新">
    <div class="ipo-list-page">
      <div class="toolbar">
        <el-button type="primary" :loading="crawlLoading" @click="triggerIpoCrawl">
          {{ crawlLoading ? "抓取中..." : "抓取新股打新" }}
        </el-button>
        <span v-if="crawlMessage" class="crawl-msg">{{ crawlMessage }}</span>
      </div>

      <div v-if="loading" class="state">加载中...</div>
      <div v-else-if="error" class="state error">{{ error }} <el-button plain @click="load">重试</el-button></div>

      <template v-else>
        <section v-if="open.length" class="section">
          <h2 class="section-title">申购中</h2>
          <ul class="list">
            <li v-for="item in open" :key="item.symbol" class="list-item">
              <IpoRow :item="item" @click="onItemClick(item)" />
            </li>
          </ul>
        </section>

        <section v-if="closed.length" class="section">
          <h2 class="section-title">已结束</h2>
          <ul class="list">
            <li v-for="item in closed" :key="item.symbol" class="list-item">
              <IpoRow :item="item" @click="onItemClick(item)" />
            </li>
          </ul>
        </section>

        <p v-if="list.length === 0" class="empty">暂无新股数据</p>
      </template>
    </div>

    <IpoDetail :item="selected" @close="closeDetail" />
  </UiProLayout>
</template>

<style scoped>
.ipo-list-page {
  border: 1px solid rgba(123, 150, 187, 0.26);
  background: linear-gradient(170deg, rgba(16, 24, 37, 0.88), rgba(8, 13, 22, 0.95));
  border-radius: var(--ui-radius);
  padding: 0.7rem;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-bottom: 0.58rem;
}

.crawl-msg {
  font-size: 0.7rem;
  color: var(--ui-text-muted);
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

.section {
  margin-bottom: 0.82rem;
}

.section:last-child {
  margin-bottom: 0;
}

.section-title {
  margin: 0 0 0.48rem;
  font-size: 0.74rem;
  color: var(--ui-text-muted);
  letter-spacing: 0.08em;
  text-transform: uppercase;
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

.empty {
  margin: 0;
  padding: 0.95rem;
  border-radius: var(--ui-radius-sm);
  border: 1px dashed rgba(121, 151, 192, 0.34);
  color: var(--ui-text-muted);
  text-align: center;
}

@media (max-width: 620px) {
  .ipo-list-page {
    padding: 0.6rem;
  }
}
</style>
