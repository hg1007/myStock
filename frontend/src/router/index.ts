import { createRouter, createWebHistory } from "vue-router";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: "/", redirect: "/dashboard" },
    {
      path: "/dashboard",
      name: "Dashboard",
      component: () => import("../pages/DashboardPage.vue"),
      meta: { title: "个性化看板" },
    },
    {
      path: "/hot-stocks",
      name: "HotStocks",
      component: () => import("../pages/HotStocksPage.vue"),
      meta: { title: "热门股票" },
    },
    {
      path: "/ipos",
      name: "Ipos",
      component: () => import("../pages/IpoListPage.vue"),
      meta: { title: "新股打新" },
    },
    {
      path: "/ipo-calendar",
      name: "IpoCalendar",
      component: () => import("../pages/IpoCalendarPage.vue"),
      meta: { title: "新股日历" },
    },
    {
      path: "/watch-groups",
      name: "WatchGroups",
      component: () => import("../pages/WatchGroupsPage.vue"),
      meta: { title: "自选分组" },
    },
    {
      path: "/stocks/:symbol",
      name: "StockDetail",
      component: () => import("../pages/StockDetailPage.vue"),
      meta: { title: "标的详情" },
    },
  ],
});

router.afterEach((to) => {
  document.title = (to.meta.title as string) ?? "myStock";
});

export default router;
