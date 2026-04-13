import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia } from "pinia";
import ElementPlus from "element-plus";
import HotStocksPage from "./HotStocksPage.vue";
import * as hotStocksApi from "../services/hotStocksApi";

vi.mock("../services/hotStocksApi", () => ({ fetchHotStocks: vi.fn() }));
vi.mock("../services/watchApi", () => ({
  fetchWatchList: vi.fn().mockResolvedValue({ data: [] }),
  fetchWatchGroups: vi.fn().mockResolvedValue({ data: [{ name: "默认分组", count: 0, createdAt: new Date().toISOString() }] }),
  createWatchGroup: vi.fn().mockResolvedValue({}),
  updateWatchGroup: vi.fn().mockResolvedValue({}),
  fetchNotifications: vi.fn().mockResolvedValue({ data: [] }),
  addWatch: vi.fn(),
  removeWatch: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(hotStocksApi.fetchHotStocks).mockRejectedValue(new Error("Network error"));
});

describe("HotStocksPage", () => {
  it("shows error and retry when fetch fails", async () => {
    const wrapper = mount(HotStocksPage, {
      global: {
        plugins: [createPinia(), ElementPlus],
        stubs: { RouterLink: true },
      },
    });
    await flushPromises();
    expect(wrapper.text()).toMatch(/Network error|加载失败/);
    const retryBtn = wrapper.findAll("button").find((w) => w.text().includes("重试"));
    expect(retryBtn).toBeDefined();
  });
});


