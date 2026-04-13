import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import WatchButton from "./WatchButton.vue";
import { createPinia, setActivePinia } from "pinia";
import ElementPlus from "element-plus";
import { useWatchStore } from "../store/watch";

vi.mock("../services/watchApi", () => ({
  fetchWatchList: vi.fn().mockResolvedValue({ data: [] }),
  fetchWatchGroups: vi.fn().mockResolvedValue({ data: [{ name: "默认分组", count: 0, createdAt: new Date().toISOString() }] }),
  createWatchGroup: vi.fn().mockResolvedValue({}),
  updateWatchGroup: vi.fn().mockResolvedValue({}),
  fetchNotifications: vi.fn().mockResolvedValue({ data: [] }),
  addWatch: vi.fn().mockResolvedValue({}),
  removeWatch: vi.fn().mockResolvedValue({ removed: true }),
}));

describe("WatchButton", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("renders 关注 when not watching", () => {
    const wrapper = mount(WatchButton, {
      props: { symbol: "600519", targetType: "stock" },
      global: { plugins: [createPinia(), ElementPlus] },
    });
    expect(wrapper.text()).toContain("关注");
  });

  it("renders 已关注 when watching", async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useWatchStore();
    store.list = [
      {
        userId: "default",
        targetSymbol: "600519",
        targetType: "stock",
        createdAt: new Date().toISOString(),
        groupName: "默认分组",
      },
    ];
    const wrapper = mount(WatchButton, {
      props: { symbol: "600519", targetType: "stock" },
      global: { plugins: [pinia, ElementPlus] },
    });
    expect(wrapper.text()).toContain("已关注");
  });
});


