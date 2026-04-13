import fs from "fs/promises";
import { config } from "../utils/config";
import type { IpoItemRaw } from "../crawlers/iposCrawler";

export type IpoStatus = "upcoming" | "open" | "closed";

export interface IpoItem extends IpoItemRaw {
  status: IpoStatus;
}

export interface IpoCalendarEvent {
  type: "start" | "end";
  symbol: string;
  name: string;
  market: string;
  status: IpoStatus;
}

export interface IpoCalendarDay {
  date: string;
  events: IpoCalendarEvent[];
}

function computeStatus(applyStart: string, applyEnd: string, now: Date): IpoStatus {
  const start = new Date(applyStart).getTime();
  const end = new Date(applyEnd).getTime();
  const t = now.getTime();
  if (t < start) return "upcoming";
  if (t <= end) return "open";
  return "closed";
}

async function readIposRaw(): Promise<IpoItemRaw[]> {
  try {
    const raw = await fs.readFile(config.iposPath, "utf-8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

export async function getIpos(statusFilter?: IpoStatus): Promise<IpoItem[]> {
  const now = new Date();
  const raw = await readIposRaw();
  const list: IpoItem[] = raw.map((item) => ({
    ...item,
    status: computeStatus(item.applyStartDate, item.applyEndDate, now),
  }));

  if (statusFilter) {
    return list.filter((i) => i.status === statusFilter);
  }
  return list.sort((a, b) => new Date(a.applyStartDate).getTime() - new Date(b.applyStartDate).getTime());
}

function inMonth(isoDate: string, month: string): boolean {
  return isoDate.slice(0, 7) === month;
}

export async function getIpoCalendar(month?: string): Promise<IpoCalendarDay[]> {
  const list = await getIpos();
  const targetMonth = month && /^\d{4}-\d{2}$/.test(month) ? month : new Date().toISOString().slice(0, 7);
  const bucket = new Map<string, IpoCalendarEvent[]>();

  for (const item of list) {
    const startDate = item.applyStartDate.slice(0, 10);
    const endDate = item.applyEndDate.slice(0, 10);

    if (inMonth(item.applyStartDate, targetMonth)) {
      const arr = bucket.get(startDate) ?? [];
      arr.push({ type: "start", symbol: item.symbol, name: item.name, market: item.market, status: item.status });
      bucket.set(startDate, arr);
    }
    if (endDate !== startDate && inMonth(item.applyEndDate, targetMonth)) {
      const arr = bucket.get(endDate) ?? [];
      arr.push({ type: "end", symbol: item.symbol, name: item.name, market: item.market, status: item.status });
      bucket.set(endDate, arr);
    }
  }

  return [...bucket.entries()]
    .map(([date, events]) => ({ date, events }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}
