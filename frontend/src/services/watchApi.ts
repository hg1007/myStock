import { requestJson } from "./httpClient";

export interface WatchItem {
  userId: string;
  targetSymbol: string;
  targetType: "stock" | "ipo";
  createdAt: string;
  enableIpoRemind?: boolean | null;
  enablePriceAlert?: boolean | null;
  groupName?: string;
}

export interface WatchGroupItem {
  name: string;
  count: number;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  targetSymbol: string;
  targetType: string;
  message: string;
  remindKind: "1d" | "1h";
  createdAt: string;
  read?: boolean;
}

export async function fetchWatchList(group?: string): Promise<{ data: WatchItem[] }> {
  const query = group ? `?group=${encodeURIComponent(group)}` : "";
  return requestJson<{ data: WatchItem[] }>(`/api/watch${query}`);
}

export async function addWatch(
  targetSymbol: string,
  targetType: "stock" | "ipo",
  enableIpoRemind?: boolean,
  groupName?: string
): Promise<WatchItem> {
  return requestJson<WatchItem>("/api/watch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetSymbol, targetType, enableIpoRemind, groupName }),
  });
}

export async function updateWatchGroup(
  targetSymbol: string,
  targetType: "stock" | "ipo",
  groupName: string
): Promise<WatchItem> {
  return requestJson<WatchItem>("/api/watch/group", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetSymbol, targetType, groupName }),
  });
}

export async function removeWatch(targetSymbol: string, targetType: "stock" | "ipo"): Promise<{ removed: boolean }> {
  return requestJson<{ removed: boolean }>(
    `/api/watch?symbol=${encodeURIComponent(targetSymbol)}&targetType=${encodeURIComponent(targetType)}`,
    { method: "DELETE" }
  );
}

export async function fetchWatchGroups(): Promise<{ data: WatchGroupItem[] }> {
  return requestJson<{ data: WatchGroupItem[] }>("/api/watch/groups");
}

export async function createWatchGroup(name: string): Promise<{ name: string; createdAt: string }> {
  return requestJson<{ name: string; createdAt: string }>("/api/watch/groups", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

export async function fetchNotifications(): Promise<{ data: NotificationItem[] }> {
  return requestJson<{ data: NotificationItem[] }>("/api/notifications");
}
