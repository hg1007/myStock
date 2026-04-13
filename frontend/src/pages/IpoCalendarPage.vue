<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import UiProLayout from "../ui-ux-pro-max/UiProLayout.vue";
import { fetchIpoCalendar, type IpoCalendarDay } from "../services/iposApi";

const loading = ref(true);
const error = ref<string | null>(null);
const month = ref(new Date().toISOString().slice(0, 7));
const days = ref<IpoCalendarDay[]>([]);
const selectedDate = ref<string | null>(null);

function parseMonth(value: string): { year: number; month: number } {
  const [yRaw, mRaw] = value.split("-");
  const year = Number(yRaw);
  const month = Number(mRaw);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return { year, month };
}

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatMonthLabel(value: string): string {
  const [y, m] = value.split("-");
  return `${y}年${m}月`;
}

const dayMap = computed(() => {
  const map = new Map<string, IpoCalendarDay>();
  for (const d of days.value) map.set(d.date, d);
  return map;
});

const calendarCells = computed(() => {
  const { year, month: m } = parseMonth(month.value);
  const first = new Date(year, m - 1, 1);
  const firstWeekday = (first.getDay() + 6) % 7;
  const totalDays = new Date(year, m, 0).getDate();
  const cells: Array<{ date: string | null; day: number | null; count: number }> = [];
  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push({ date: null, day: null, count: 0 });
  }
  for (let d = 1; d <= totalDays; d += 1) {
    const date = `${month.value}-${String(d).padStart(2, "0")}`;
    const count = dayMap.value.get(date)?.events.length ?? 0;
    cells.push({ date, day: d, count });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ date: null, day: null, count: 0 });
  }
  return cells;
});

const selectedEvents = computed(() => {
  if (!selectedDate.value) return [];
  return dayMap.value.get(selectedDate.value)?.events ?? [];
});

async function loadCalendar() {
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchIpoCalendar(month.value);
    days.value = res.days;
    const today = toDateKey(new Date());
    selectedDate.value = days.value.some((d) => d.date === today) ? today : days.value[0]?.date ?? null;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
  } finally {
    loading.value = false;
  }
}

function prevMonth() {
  const { year, month: m } = parseMonth(month.value);
  const d = new Date(year, m - 2, 1);
  month.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  loadCalendar();
}

function nextMonth() {
  const { year, month: m } = parseMonth(month.value);
  const d = new Date(year, m, 1);
  month.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  loadCalendar();
}

onMounted(() => {
  loadCalendar();
});
</script>

<template>
  <UiProLayout title="新股日历">
    <section class="ipo-calendar-page">
      <header class="toolbar">
        <el-button plain @click="prevMonth">上月</el-button>
        <h2>{{ formatMonthLabel(month) }}</h2>
        <el-button plain @click="nextMonth">下月</el-button>
      </header>

      <div v-if="loading" class="state">加载中...</div>
      <div v-else-if="error" class="state error">{{ error }}</div>

      <template v-else>
        <div class="week-head">
          <span>周一</span><span>周二</span><span>周三</span><span>周四</span><span>周五</span><span>周六</span><span>周日</span>
        </div>

        <div class="calendar-grid">
          <el-button
            v-for="(cell, idx) in calendarCells"
            :key="`${cell.date ?? 'blank'}-${idx}`"
            class="cell"
            :class="{ blank: !cell.date, active: cell.date === selectedDate, has: !!cell.count }"
            :disabled="!cell.date"
            @click="selectedDate = cell.date"
          >
            <span class="day">{{ cell.day ?? '' }}</span>
            <span v-if="cell.count" class="count">{{ cell.count }} 事件</span>
          </el-button>
        </div>

        <section class="detail">
          <h3>{{ selectedDate ? `${selectedDate} 事件` : '本月暂无事件' }}</h3>
          <ul v-if="selectedEvents.length" class="events">
            <li v-for="(event, idx) in selectedEvents" :key="`${event.symbol}-${event.type}-${idx}`">
              <span :class="['tag', event.type === 'start' ? 'start' : 'end']">{{ event.type === 'start' ? '申购开始' : '申购截止' }}</span>
              <strong>{{ event.name }}</strong>
              <span class="symbol">{{ event.symbol }} · {{ event.market }}</span>
            </li>
          </ul>
          <p v-else class="empty">该日期暂无新股事件</p>
        </section>
      </template>
    </section>
  </UiProLayout>
</template>

<style scoped>
.ipo-calendar-page {
  border: 1px solid rgba(123, 150, 187, 0.26);
  background: var(--ui-panel-bg);
  border-radius: var(--ui-radius);
  padding: 0.72rem;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.56rem;
}

.toolbar h2 {
  margin: 0;
  font-size: 0.96rem;
}

.state {
  padding: 0.75rem;
  color: var(--ui-text-muted);
  border: 1px dashed rgba(121, 151, 192, 0.34);
  border-radius: var(--ui-radius-sm);
}

.state.error {
  color: #ff8f8f;
}

.week-head {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.3rem;
  margin-bottom: 0.3rem;
}

.week-head span {
  text-align: center;
  font-size: 0.68rem;
  color: var(--ui-text-muted);
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.3rem;
}

.cell {
  min-height: 64px;
  width: 100%;
  height: auto;
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: 7px;
  background: color-mix(in oklab, var(--ui-panel-bg-soft) 82%, transparent);
  text-align: left;
  padding: 0.34rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.cell.blank {
  opacity: 0.2;
}

.cell.active {
  border-color: rgba(49, 184, 216, 0.64);
}

.cell.has {
  background: color-mix(in oklab, var(--ui-accent) 12%, var(--ui-panel-bg-soft));
}

.day {
  font-size: 0.82rem;
  font-weight: 600;
}

.count {
  font-size: 0.62rem;
  color: var(--ui-accent);
}

.detail {
  margin-top: 0.6rem;
  border-top: 1px solid rgba(118, 144, 181, 0.24);
  padding-top: 0.5rem;
}

.detail h3 {
  margin: 0 0 0.4rem;
  font-size: 0.8rem;
}

.events {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.events li {
  border: 1px solid rgba(118, 144, 181, 0.24);
  border-radius: 7px;
  padding: 0.34rem 0.44rem;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

:deep(.calendar-grid .el-button + .el-button) {
  margin-left: 0;
}

.tag {
  font-size: 0.62rem;
  border-radius: 5px;
  padding: 0.08rem 0.28rem;
}

.tag.start {
  background: rgba(36, 191, 134, 0.2);
  color: #7be4b9;
}

.tag.end {
  background: rgba(255, 90, 90, 0.2);
  color: #ff8f8f;
}

.symbol {
  color: var(--ui-text-muted);
  font-size: 0.68rem;
}

.empty {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.72rem;
}

@media (max-width: 860px) {
  .calendar-grid,
  .week-head {
    gap: 0.2rem;
  }

  .cell {
    min-height: 56px;
    padding: 0.26rem;
  }
}
</style>
