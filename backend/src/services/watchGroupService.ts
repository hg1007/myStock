import fs from "fs/promises";
import path from "path";
import { config, DEFAULT_USER_ID } from "../utils/config";

export const DEFAULT_WATCH_GROUP = "默认分组";

export interface WatchGroupItem {
  userId: string;
  name: string;
  order: number;
  createdAt: string;
}

async function readGroups(): Promise<WatchGroupItem[]> {
  try {
    const raw = (await fs.readFile(config.watchGroupsPath, "utf-8")).replace(/^\uFEFF/, "");
    try {
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data : [];
    } catch {
      const end = raw.lastIndexOf("]");
      if (end >= 0) {
        const recovered = raw.slice(0, end + 1);
        const data = JSON.parse(recovered);
        if (Array.isArray(data)) {
          await fs.writeFile(config.watchGroupsPath, JSON.stringify(data, null, 2), "utf-8");
          return data;
        }
      }
      throw new Error("watch-groups.json is invalid");
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

async function writeGroups(list: WatchGroupItem[]): Promise<void> {
  await fs.mkdir(path.dirname(config.watchGroupsPath), { recursive: true });
  await fs.writeFile(config.watchGroupsPath, JSON.stringify(list, null, 2), "utf-8");
}

export async function ensureDefaultWatchGroup(userId: string = DEFAULT_USER_ID): Promise<void> {
  const list = await readGroups();
  const hasDefault = list.some((g) => g.userId === userId && g.name === DEFAULT_WATCH_GROUP);
  if (hasDefault) return;
  const sameUser = list.filter((g) => g.userId === userId);
  list.push({
    userId,
    name: DEFAULT_WATCH_GROUP,
    order: sameUser.length,
    createdAt: new Date().toISOString(),
  });
  await writeGroups(list);
}

export async function getWatchGroups(userId: string = DEFAULT_USER_ID): Promise<WatchGroupItem[]> {
  await ensureDefaultWatchGroup(userId);
  const list = await readGroups();
  return list
    .filter((g) => g.userId === userId)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export async function createWatchGroup(userId: string, name: string): Promise<WatchGroupItem> {
  const normalized = name.trim();
  if (!normalized) {
    throw new Error("group name required");
  }
  const list = await readGroups();
  const exists = list.some(
    (g) => g.userId === userId && g.name.toLocaleLowerCase() === normalized.toLocaleLowerCase()
  );
  if (exists) {
    const existing = list.find(
      (g) => g.userId === userId && g.name.toLocaleLowerCase() === normalized.toLocaleLowerCase()
    )!;
    return existing;
  }
  const nextOrder = list.filter((g) => g.userId === userId).length;
  const item: WatchGroupItem = {
    userId,
    name: normalized,
    order: nextOrder,
    createdAt: new Date().toISOString(),
  };
  list.push(item);
  await writeGroups(list);
  return item;
}

export async function hasWatchGroup(userId: string, groupName: string): Promise<boolean> {
  const groups = await getWatchGroups(userId);
  return groups.some((g) => g.name === groupName);
}
