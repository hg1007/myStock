import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia } from "pinia";
import ElementPlus from "element-plus";
import IpoListPage from "./IpoListPage.vue";

vi.mock("../services/iposApi", () => ({ fetchIpos: vi.fn().mockResolvedValue({ data: [] }) }));
vi.mock("../services/watchApi", () => ({
  fetchWatchList: vi.fn().mockResolvedValue({ data: [] }),
  fetchWatchGroups: vi.fn().mockResolvedValue({ data: [{ name: "默认分组", count: 0, createdAt: new Date().toISOString() }] }),
  createWatchGroup: vi.fn().mockResolvedValue({}),
  updateWatchGroup: vi.fn().mockResolvedValue({}),
  fetchNotifications: vi.fn().mockResolvedValue({ data: [] }),
  addWatch: vi.fn(),
  removeWatch: vi.fn(),
}));

describe("IpoListPage", () => {
  it("shows empty state when no ipos", async () => {
    const wrapper = mount(IpoListPage, {
      global: { plugins: [createPinia(), ElementPlus], stubs: { RouterLink: true } },
    });
    await flushPromises();
    expect(wrapper.text()).toContain("暂无新股数据");
  });
});


