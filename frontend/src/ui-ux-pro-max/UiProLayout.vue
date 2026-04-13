<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useColorMode } from "@vueuse/core";
import { Loading } from "@element-plus/icons-vue";
import { useWatchStore } from "../store/watch";
import { runCrawlers } from "../services/crawlersApi";
import { useRequestLoading } from "../services/httpClient";
import NotificationBar from "../components/NotificationBar.vue";

defineProps<{ title: string }>();

const watchStore = useWatchStore();
const { loading: apiLoading, pendingCount } = useRequestLoading();
const crawlerLoading = ref(false);
const crawlerMessage = ref<string | null>(null);
const crawlerMode = ref<"hs300" | "csi500" | "hot" | null>(null);
const globalBlocking = computed(() => apiLoading.value || crawlerLoading.value);

const colorMode = useColorMode({
  attribute: "data-theme-mode",
  storageKey: "ui-theme-mode",
  initialValue: "dark",
  modes: {
    dark: "dark",
    light: "light",
  },
});

function setTheme(value: "dark" | "light") {
  colorMode.value = value;
}

onMounted(() => {
  watchStore.loadWatches().catch(() => {
    // Ignore initial load failures; pages will surface actionable errors.
  });
  if (colorMode.value !== "dark" && colorMode.value !== "light") {
    setTheme("dark");
  }
});

async function triggerCrawlers() {
  if (crawlerLoading.value || !crawlerMode.value) return;
  crawlerLoading.value = true;
  crawlerMessage.value = null;
  try {
    const res = await runCrawlers(crawlerMode.value);
    if (res.ok) {
      crawlerMessage.value = res.warning ? `${res.message ?? "数据已更新"}（提示：${res.warning}）` : res.message ?? "数据已更新";
      const detail = {
        at: new Date().toISOString(),
        message: res.message ?? "数据已更新",
        warning: res.warning ?? null,
        mode: crawlerMode.value,
        hotStocks: res.hotStocks ?? null,
      };
      localStorage.setItem("last-crawler-result", JSON.stringify(detail));
      window.dispatchEvent(new CustomEvent("crawlers-done", { detail }));
      setTimeout(() => {
        crawlerMessage.value = null;
      }, 6000);
    } else {
      crawlerMessage.value = res.error ?? "抓取失败";
    }
  } finally {
    crawlerLoading.value = false;
  }
}
</script>

<template>
  <div class="ui-pro-layout" :aria-busy="globalBlocking">
    <div v-if="apiLoading" class="global-loading-line"></div>
    <div v-if="globalBlocking" class="global-blocker">
      <div class="global-blocker-card">
        <el-icon class="global-blocker-icon is-loading"><Loading /></el-icon>
        <span>{{
          crawlerLoading ? "正在抓取基础数据（热门/IPO/市场快照），请稍候..." : "正在请求数据，请稍候..."
        }}</span>
      </div>
    </div>

    <nav class="nav">
      <div class="brand">
        <span class="brand-dot" aria-hidden="true"></span>
        <div class="brand-copy">
          <strong>myStock</strong>
          <span>Trading Console</span>
        </div>
      </div>
      <div class="nav-left">
        <router-link to="/dashboard" class="nav-link">看板</router-link>
        <router-link to="/hot-stocks" class="nav-link">热门股票</router-link>
        <router-link to="/ipos" class="nav-link">新股打新</router-link>
        <router-link to="/ipo-calendar" class="nav-link">新股日历</router-link>
        <router-link to="/watch-groups" class="nav-link">自选分组</router-link>
      </div>
      <div class="nav-right">
        <div class="theme-switch">
          <span>抓取模式</span>
          <el-select v-model="crawlerMode" size="small" style="width: 124px" placeholder="请选择">
            <el-option label="沪深300" value="hs300" />
            <el-option label="中证500" value="csi500" />
            <el-option label="热门" value="hot" />
          </el-select>
        </div>
        <div class="theme-switch">
          <span>主题</span>
          <el-select
            :model-value="colorMode"
            size="small"
            style="width: 88px"
            @change="setTheme"
          >
            <el-option label="夜间" value="dark" />
            <el-option label="白天" value="light" />
          </el-select>
        </div>
        <el-button
          type="primary"
          class="btn-crawler"
          :loading="crawlerLoading"
          :disabled="!crawlerMode"
          @click="triggerCrawlers"
        >
          {{ crawlerLoading ? "抓取中..." : "抓取基础数据" }}
        </el-button>
        <span v-if="apiLoading" class="api-loading">接口请求中 {{ pendingCount }}</span>
        <span v-if="crawlerMessage" class="crawler-msg">{{ crawlerMessage }}</span>
        <NotificationBar />
      </div>
    </nav>

    <main class="main">
      <header class="page-head animate__animated animate__fadeIn anim-fast anim-soft">
        <span class="page-kicker">行情监控面板</span>
        <div class="page-title-row">
          <h1 class="page-title">{{ title }}</h1>
          <div class="page-title-actions">
            <slot name="title-actions" />
          </div>
        </div>
      </header>
      <slot />
    </main>
  </div>
</template>

<style scoped>
.ui-pro-layout {
  min-height: 100vh;
  color: var(--ui-text);
  position: relative;
}

.global-loading-line {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  z-index: 60;
  background: linear-gradient(90deg, transparent 0%, var(--ui-accent) 30%, #76c9ff 60%, transparent 100%);
  animation: loading-line 1s linear infinite;
}

.global-blocker {
  position: fixed;
  inset: 0;
  z-index: 120;
  background: color-mix(in oklab, var(--ui-overlay) 82%, rgba(2, 8, 16, 0.86));
  backdrop-filter: blur(4px);
  display: grid;
  place-items: center;
}

.global-blocker-card {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.65rem 0.9rem;
  border-radius: 10px;
  border: 1px solid color-mix(in oklab, var(--ui-accent) 42%, var(--ui-border) 58%);
  background: var(--ui-panel-bg);
  color: var(--ui-text);
  box-shadow: var(--ui-shadow);
  font-size: 0.82rem;
  font-weight: 600;
}

.global-blocker-icon {
  color: var(--ui-accent);
}

.nav {
  position: sticky;
  top: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.64rem 1rem;
  background: var(--ui-nav-bg);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--ui-nav-border);
}

.brand {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  min-width: 128px;
}

.brand-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: radial-gradient(circle at 36% 36%, color-mix(in oklab, var(--ui-accent) 75%, white) 8%, var(--ui-accent) 62%, color-mix(in oklab, var(--ui-accent) 45%, #000) 100%);
  box-shadow: 0 0 0 2px color-mix(in oklab, var(--ui-accent) 24%, transparent);
}

.brand-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.08;
}

.brand-copy strong {
  font-size: 0.85rem;
  letter-spacing: 0.03em;
}

.brand-copy span {
  font-size: 0.64rem;
  color: var(--ui-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.13em;
}

.nav-left {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.nav-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.theme-switch {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  border: 1px solid var(--ui-border);
  border-radius: 6px;
  padding: 0.18rem 0.28rem;
  background: var(--ui-surface);
}

.theme-switch span {
  color: var(--ui-text-muted);
  font-size: 0.68rem;
}

.nav-link {
  color: var(--ui-text-muted);
  text-decoration: none;
  font-weight: 600;
  font-size: 0.77rem;
  letter-spacing: 0.04em;
  padding: 0.34rem 0.58rem;
  border: 1px solid transparent;
  border-radius: 6px;
  transition: color 0.2s ease, background 0.2s ease, border-color 0.2s ease;
}

.nav-link:hover {
  color: var(--ui-text);
  background: var(--ui-nav-link-hover-bg);
}

.nav-link.router-link-active {
  color: var(--ui-nav-link-active-text);
  background: var(--ui-nav-link-active-bg);
  border-color: var(--ui-nav-link-active-border);
}

.crawler-msg {
  max-width: 12.5rem;
  font-size: 0.7rem;
  color: var(--ui-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.api-loading {
  font-size: 0.66rem;
  color: var(--ui-text-muted);
  padding: 0.15rem 0.38rem;
  border-radius: 999px;
  border: 1px solid color-mix(in oklab, var(--ui-accent) 45%, transparent);
  background: color-mix(in oklab, var(--ui-accent) 12%, transparent);
}

.main {
  width: min(1280px, 100% - 1.4rem);
  margin: 0 auto;
  padding: 0.85rem 0 1.4rem;
}

.page-head {
  margin-bottom: 0.7rem;
}

.page-kicker {
  display: inline-block;
  color: var(--ui-text-muted);
  font-size: 0.65rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.16em;
  margin-bottom: 0.08rem;
}

.page-title {
  margin: 0;
  font-size: clamp(1.2rem, 2.1vw, 1.58rem);
  letter-spacing: 0.02em;
  font-weight: 700;
}

.page-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
}

.page-title-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

@media (max-width: 980px) {
  .nav {
    flex-wrap: wrap;
    row-gap: 0.5rem;
  }

  .brand {
    order: 1;
  }

  .nav-left {
    order: 3;
    width: 100%;
  }

  .nav-right {
    order: 2;
    margin-left: auto;
  }
}

@media (max-width: 700px) {
  .nav {
    padding: 0.62rem 0.75rem;
    gap: 0.52rem;
  }

  .nav-right {
    width: 100%;
    justify-content: flex-start;
    flex-wrap: wrap;
    margin-left: 0;
  }

  .main {
    width: min(1240px, 100% - 1rem);
  }
}

@keyframes loading-line {
  0% {
    transform: translateX(-100%);
    opacity: 0.35;
  }
  50% {
    opacity: 1;
  }
  100% {
    transform: translateX(100%);
    opacity: 0.35;
  }
}
</style>


