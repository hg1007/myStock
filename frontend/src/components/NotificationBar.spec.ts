import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";
import NotificationBar from "./NotificationBar.vue";
import { createPinia } from "pinia";
import ElementPlus from "element-plus";

vi.mock("../services/watchApi", () => ({
  fetchWatchList: vi.fn().mockResolvedValue({ data: [] }),
  fetchWatchGroups: vi.fn().mockResolvedValue({ data: [{ name: "默认分组", count: 0, createdAt: new Date().toISOString() }] }),
  createWatchGroup: vi.fn().mockResolvedValue({}),
  updateWatchGroup: vi.fn().mockResolvedValue({}),
  fetchNotifications: vi.fn().mockResolvedValue({ data: [] }),
  addWatch: vi.fn(),
  removeWatch: vi.fn(),
}));

describe("NotificationBar", () => {
  it("renders trigger button with 站内提醒", () => {
    const wrapper = mount(NotificationBar, {
      global: { plugins: [createPinia(), ElementPlus] },
    });
    expect(wrapper.text()).toContain("站内提醒");
  });

  it("shows empty state when no notifications", async () => {
    const wrapper = mount(NotificationBar, {
      global: { plugins: [createPinia(), ElementPlus] },
    });
    await wrapper.find(".trigger").trigger("click");
    await wrapper.vm.$nextTick();
    expect(wrapper.text()).toContain("暂无提醒");
  });
});


