<script setup lang="ts">
import { onMounted, ref, computed } from "vue";
import { useWatchStore } from "../store/watch";
import UiProCard from "../ui-ux-pro-max/UiProCard.vue";

const store = useWatchStore();
const open = ref(false);

onMounted(async () => {
  await store.loadNotifications();
});

const list = computed(() => store.notifications);

function toggle() {
  open.value = !open.value;
  if (open.value) {
    store.loadNotifications();
  }
}
</script>

<template>
  <div class="notification-bar">
    <el-button type="primary" plain class="trigger" @click="toggle">
      站内提醒
      <span v-if="list.length" class="badge">{{ list.length }}</span>
    </el-button>
    <div v-if="open" class="panel">
      <div class="panel-head">打新提醒</div>
      <div v-if="list.length === 0" class="empty">暂无提醒</div>
      <ul v-else class="list">
        <li v-for="n in list" :key="n.id" class="item">
          <UiProCard>
            <div class="msg">{{ n.message }}</div>
            <div class="time">{{ n.createdAt.slice(0, 19).replace("T", " ") }}</div>
          </UiProCard>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.notification-bar {
  position: relative;
}

.trigger {
  padding: 0.34rem 0.6rem;
  border-radius: 7px;
  font-size: 0.73rem;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.badge {
  min-width: 1.15rem;
  padding: 0.06rem 0.28rem;
  border-radius: 6px;
  text-align: center;
  background: rgba(255, 107, 138, 0.2);
  color: #ff8ca5;
  font-size: 0.72rem;
}

.panel {
  position: absolute;
  top: calc(100% + 0.45rem);
  right: 0;
  min-width: min(360px, 80vw);
  max-height: 360px;
  overflow: auto;
  border-radius: 8px;
  border: 1px solid rgba(120, 149, 190, 0.36);
  background: var(--ui-surface-strong);
  box-shadow: var(--ui-shadow);
  z-index: 50;
}

.panel-head {
  padding: 0.48rem 0.62rem;
  font-size: 0.67rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--ui-text-muted);
  border-bottom: 1px solid rgba(157, 185, 230, 0.16);
}

.empty {
  padding: 0.8rem;
  color: var(--ui-text-muted);
}

.list {
  list-style: none;
  margin: 0;
  padding: 0.38rem;
}

.item {
  margin-bottom: 0.34rem;
}

.item:last-child {
  margin-bottom: 0;
}

.msg {
  color: var(--ui-text);
  font-size: 0.75rem;
}

.time {
  margin-top: 0.2rem;
  color: var(--ui-text-muted);
  font-size: 0.66rem;
  font-family: "Roboto Mono", monospace;
}
</style>

