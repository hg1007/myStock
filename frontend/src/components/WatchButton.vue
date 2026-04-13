<script setup lang="ts">
import { ref, computed } from "vue";
import { useWatchStore } from "../store/watch";

const props = defineProps<{
  symbol: string;
  targetType: "stock" | "ipo";
}>();

const store = useWatchStore();
const loading = ref(false);

const watched = computed(() => store.isWatching(props.symbol, props.targetType));

async function toggle() {
  if (loading.value) return;
  loading.value = true;
  try {
    if (watched.value) {
      await store.removeWatch(props.symbol, props.targetType);
    } else {
      await store.addWatch(props.symbol, props.targetType, props.targetType === "ipo");
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <el-button type="primary" plain class="watch-btn" :class="{ watched }" :disabled="loading" @click="toggle">
    {{ watched ? "已关注" : "关注" }}
  </el-button>
</template>

<style scoped>
.watch-btn {
  min-width: 4.5rem;
  padding: 0.2rem 0.48rem;
  font-size: 0.69rem;
}
</style>
