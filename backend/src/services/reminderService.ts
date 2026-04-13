import { getIpos } from "./iposService";
import { getWatches, type WatchItem } from "./watchService";
import { getNotifications, addNotification, hasNotification } from "./notificationService";
import { DEFAULT_USER_ID } from "../utils/config";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * 根据 IpoItem.applyStartDate 计算提前 1 天和 1 小时的提醒时间点（毫秒时间戳）。
 */
export function getRemindTimeSlots(applyStartDate: string): { at1d: number; at1h: number } {
  const start = new Date(applyStartDate).getTime();
  return {
    at1d: start - ONE_DAY_MS,
    at1h: start - ONE_HOUR_MS,
  };
}

/**
 * 扫描关注列表与新股数据，对已到点的打新提醒写入站内通知（每个用户+新股+1d/1h 仅生成一次）。
 */
export async function runReminderCheck(userId: string = DEFAULT_USER_ID): Promise<void> {
  const now = Date.now();
  const watches = await getWatches(userId);
  const ipoWatches = watches.filter(
    (w): w is WatchItem & { enableIpoRemind: true } =>
      w.targetType === "ipo" && w.enableIpoRemind === true
  );
  if (ipoWatches.length === 0) return;

  const ipos = await getIpos();
  let notifications = await getNotifications(userId);

  for (const watch of ipoWatches) {
    const ipo = ipos.find((i) => i.symbol === watch.targetSymbol);
    if (!ipo) continue;
    const { at1d, at1h } = getRemindTimeSlots(ipo.applyStartDate);
    const name = ipo.name;

    if (now >= at1d && !hasNotification(notifications, userId, watch.targetSymbol, "1d")) {
      const n = await addNotification(
        userId,
        watch.targetSymbol,
        "ipo",
        `「${name}」将于 1 天后开始申购，请留意。`,
        "1d"
      );
      notifications = [...notifications, n];
    }
    if (now >= at1h && !hasNotification(notifications, userId, watch.targetSymbol, "1h")) {
      const n = await addNotification(
        userId,
        watch.targetSymbol,
        "ipo",
        `「${name}」将于 1 小时后开始申购，请留意。`,
        "1h"
      );
      notifications = [...notifications, n];
    }
  }
}
