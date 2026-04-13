import { defineStore } from "pinia";
import { computed, ref } from "vue";
import {
  fetchWatchList,
  fetchWatchGroups,
  fetchNotifications,
  addWatch as apiAddWatch,
  removeWatch as apiRemoveWatch,
  createWatchGroup as apiCreateWatchGroup,
  updateWatchGroup as apiUpdateWatchGroup,
  type WatchItem,
  type WatchGroupItem,
  type NotificationItem,
} from "../services/watchApi";

export const useWatchStore = defineStore("watch", () => {
  const list = ref<WatchItem[]>([]);
  const groups = ref<WatchGroupItem[]>([]);
  const notifications = ref<NotificationItem[]>([]);

  const groupedWatches = computed(() => {
    const map = new Map<string, WatchItem[]>();
    for (const item of list.value) {
      const key = item.groupName ?? "默认分组";
      const arr = map.get(key) ?? [];
      arr.push(item);
      map.set(key, arr);
    }
    return map;
  });

  async function loadWatches(group?: string) {
    const res = await fetchWatchList(group);
    list.value = res.data;
  }

  async function loadWatchGroups() {
    const res = await fetchWatchGroups();
    groups.value = res.data;
  }

  async function loadNotifications() {
    const res = await fetchNotifications();
    notifications.value = res.data;
  }

  function isWatching(symbol: string, targetType: "stock" | "ipo"): boolean {
    return list.value.some((w) => w.targetSymbol === symbol && w.targetType === targetType);
  }

  async function addWatch(
    targetSymbol: string,
    targetType: "stock" | "ipo",
    enableIpoRemind?: boolean,
    groupName?: string
  ) {
    await apiAddWatch(targetSymbol, targetType, enableIpoRemind, groupName);
    await Promise.all([loadWatches(), loadWatchGroups()]);
  }

  async function removeWatch(targetSymbol: string, targetType: "stock" | "ipo") {
    await apiRemoveWatch(targetSymbol, targetType);
    await Promise.all([loadWatches(), loadWatchGroups()]);
  }

  async function createGroup(name: string) {
    await apiCreateWatchGroup(name);
    await loadWatchGroups();
  }

  async function moveToGroup(targetSymbol: string, targetType: "stock" | "ipo", groupName: string) {
    await apiUpdateWatchGroup(targetSymbol, targetType, groupName);
    await Promise.all([loadWatches(), loadWatchGroups()]);
  }

  return {
    list,
    groups,
    notifications,
    groupedWatches,
    loadWatches,
    loadWatchGroups,
    loadNotifications,
    isWatching,
    addWatch,
    removeWatch,
    createGroup,
    moveToGroup,
  };
});
