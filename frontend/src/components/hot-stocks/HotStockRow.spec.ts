import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import ElementPlus from "element-plus";
import HotStockRow from "./HotStockRow.vue";
import type { HotStockItem } from "../../services/hotStocksApi";

const item: HotStockItem = {
  symbol: "600519",
  name: "贵州茅台",
  market: "SH",
  price: 1688,
  changePercent: 1.2,
  turnover: 2_500_000_000,
  volume: 1_500_000,
  timestamp: "2026-03-04T00:00:00Z",
};

describe("HotStockRow", () => {
  it("renders name and symbol", () => {
    const wrapper = mount(HotStockRow, {
      props: { item },
      global: { plugins: [createPinia(), ElementPlus], stubs: { RouterLink: { template: "<a><slot /></a>" } } },
    });
    expect(wrapper.text()).toContain("贵州茅台");
    expect(wrapper.text()).toContain("600519");
  });

  it("renders price and change percent", () => {
    const wrapper = mount(HotStockRow, {
      props: { item },
      global: { plugins: [createPinia(), ElementPlus], stubs: { RouterLink: { template: "<a><slot /></a>" } } },
    });
    expect(wrapper.text()).toContain("1688.00");
    expect(wrapper.text()).toContain("+1.20%");
  });
});


