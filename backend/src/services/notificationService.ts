import fs from "fs/promises";
import path from "path";
import { config, DEFAULT_USER_ID } from "../utils/config";

export interface NotificationItem {
  id: string;
  userId: string;
  targetSymbol: string;
  targetType: "stock" | "ipo";
  message: string;
  remindKind: "1d" | "1h";
  createdAt: string;
  read?: boolean;
}

let idCounter = 0;
function nextId(): string {
  idCounter += 1;
  return `n-${Date.now()}-${idCounter}`;
}

async function readNotifications(): Promise<NotificationItem[]> {
  try {
    const raw = await fs.readFile(config.notificationsPath, "utf-8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

async function writeNotifications(list: NotificationItem[]): Promise<void> {
  await fs.mkdir(path.dirname(config.notificationsPath), { recursive: true });
  await fs.writeFile(config.notificationsPath, JSON.stringify(list, null, 2), "utf-8");
}

export async function getNotifications(userId: string = DEFAULT_USER_ID): Promise<NotificationItem[]> {
  const list = await readNotifications();
  return list.filter((n) => n.userId === userId).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function addNotification(
  userId: string,
  targetSymbol: string,
  targetType: "stock" | "ipo",
  message: string,
  remindKind: "1d" | "1h"
): Promise<NotificationItem> {
  const list = await readNotifications();
  const item: NotificationItem = {
    id: nextId(),
    userId,
    targetSymbol,
    targetType,
    message,
    remindKind,
    createdAt: new Date().toISOString(),
    read: false,
  };
  list.push(item);
  await writeNotifications(list);
  return item;
}

export function hasNotification(
  list: NotificationItem[],
  userId: string,
  targetSymbol: string,
  remindKind: "1d" | "1h"
): boolean {
  return list.some(
    (n) => n.userId === userId && n.targetSymbol === targetSymbol && n.remindKind === remindKind
  );
}
