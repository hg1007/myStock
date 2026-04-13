import fs from "fs/promises";
import path from "path";
import { config, DEFAULT_USER_ID } from "../utils/config";
import { DEFAULT_WATCH_GROUP } from "./watchGroupService";

export interface WatchItem {
  userId: string;
  targetSymbol: string;
  targetType: "stock" | "ipo";
  createdAt: string;
  enableIpoRemind?: boolean | null;
  enablePriceAlert?: boolean | null;
  groupName?: string;
}

function normalizeWatch(item: WatchItem): WatchItem {
  return {
    ...item,
    groupName: item.groupName?.trim() || DEFAULT_WATCH_GROUP,
  };
}

async function readWatchList(): Promise<WatchItem[]> {
  try {
    const raw = (await fs.readFile(config.watchListPath, "utf-8")).replace(/^\uFEFF/, "");
    try {
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data.map((i) => normalizeWatch(i as WatchItem)) : [];
    } catch {
      // Recover from a partially corrupted file (e.g., extra trailing characters)
      const end = raw.lastIndexOf("]");
      if (end >= 0) {
        const recovered = raw.slice(0, end + 1);
        const data = JSON.parse(recovered);
        if (Array.isArray(data)) {
          const normalized = data.map((i) => normalizeWatch(i as WatchItem));
          await fs.writeFile(config.watchListPath, JSON.stringify(normalized, null, 2), "utf-8");
          return normalized;
        }
      }
      throw new Error("watch-list.json is invalid");
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

async function writeWatchList(list: WatchItem[]): Promise<void> {
  await fs.mkdir(path.dirname(config.watchListPath), { recursive: true });
  await fs.writeFile(config.watchListPath, JSON.stringify(list.map((i) => normalizeWatch(i)), null, 2), "utf-8");
}

export async function getWatches(userId: string = DEFAULT_USER_ID): Promise<WatchItem[]> {
  const list = await readWatchList();
  return list.filter((w) => w.userId === userId);
}

export async function addWatch(
  userId: string,
  targetSymbol: string,
  targetType: "stock" | "ipo",
  options?: { enableIpoRemind?: boolean; groupName?: string }
): Promise<WatchItem> {
  const list = await readWatchList();
  const exists = list.some(
    (w) => w.userId === userId && w.targetSymbol === targetSymbol && w.targetType === targetType
  );
  if (exists) {
    const existing = list.find(
      (w) => w.userId === userId && w.targetSymbol === targetSymbol && w.targetType === targetType
    )!;
    return normalizeWatch(existing);
  }
  const item: WatchItem = normalizeWatch({
    userId,
    targetSymbol,
    targetType,
    createdAt: new Date().toISOString(),
    enableIpoRemind: targetType === "ipo" ? (options?.enableIpoRemind ?? true) : null,
    enablePriceAlert: null,
    groupName: options?.groupName,
  });
  list.push(item);
  await writeWatchList(list);
  return item;
}

export async function updateWatchGroup(
  userId: string,
  targetSymbol: string,
  targetType: "stock" | "ipo",
  groupName: string
): Promise<WatchItem | null> {
  const normalizedGroup = groupName.trim() || DEFAULT_WATCH_GROUP;
  const list = await readWatchList();
  const idx = list.findIndex(
    (w) => w.userId === userId && w.targetSymbol === targetSymbol && w.targetType === targetType
  );
  if (idx < 0) return null;
  list[idx] = normalizeWatch({ ...list[idx], groupName: normalizedGroup });
  await writeWatchList(list);
  return list[idx];
}

export async function removeWatch(
  userId: string,
  targetSymbol: string,
  targetType: "stock" | "ipo"
): Promise<boolean> {
  const list = await readWatchList();
  const prev = list.length;
  const next = list.filter(
    (w) => !(w.userId === userId && w.targetSymbol === targetSymbol && w.targetType === targetType)
  );
  if (next.length === prev) return false;
  await writeWatchList(next);
  return true;
}

export function isWatching(list: WatchItem[], targetSymbol: string, targetType: "stock" | "ipo"): boolean {
  return list.some((w) => w.targetSymbol === targetSymbol && w.targetType === targetType);
}
