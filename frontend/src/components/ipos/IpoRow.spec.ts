import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import IpoRow from "./IpoRow.vue";
import type { IpoItem } from "../../services/iposApi";

const item: IpoItem = {
  symbol: "301XXX",
  name: "示例科技",
  market: "SZ",
  industry: "计算机",
  applyStartDate: "2026-03-10T00:00:00Z",
  applyEndDate: "2026-03-12T00:00:00Z",
  issuePrice: 12.5,
  peRatio: 22,
  issueSize: 10_000_000,
  source: "mock",
  status: "upcoming",
};

describe("IpoRow", () => {
  it("renders name and status label", () => {
    const wrapper = mount(IpoRow, { props: { item } });
    expect(wrapper.text()).toContain("示例科技");
    expect(wrapper.text()).toContain("即将申购");
  });

  it("renders symbol and industry", () => {
    const wrapper = mount(IpoRow, { props: { item } });
    expect(wrapper.text()).toContain("301XXX");
    expect(wrapper.text()).toContain("计算机");
  });

  it("emits click when row is clicked", async () => {
    const wrapper = mount(IpoRow, { props: { item } });
    await wrapper.find(".ipo-row").trigger("click");
    expect(wrapper.emitted("click")).toBeDefined();
    expect(wrapper.emitted("click")!.length).toBeGreaterThanOrEqual(1);
  });
});
