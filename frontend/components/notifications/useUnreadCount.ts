"use client";

import { useCallback, useEffect, useState } from "react";
import { NOTIFICATIONS_CHANGED_EVENT, notificationsApi } from "@/lib/notifications-api";

const POLL_INTERVAL_MS = 30_000;

/**
 * Число непрочитанных уведомлений. Обновляется опросом раз в 30 секунд (только пока вкладка видна),
 * при возвращении на вкладку и по событию NOTIFICATIONS_CHANGED_EVENT (например, после «прочитать все»).
 */
export function useUnreadCount() {
  const [count, setCount] = useState(0);

  const refresh = useCallback(() => {
    notificationsApi
      .unreadCount()
      .then(setCount)
      .catch(() => {}); // нет сети / сессия истекла — просто оставляем старое число
  }, []);

  useEffect(() => {
    refresh();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, POLL_INTERVAL_MS);
    function onVisible() {
      if (document.visibilityState === "visible") refresh();
    }

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    };
  }, [refresh]);

  return count;
}

/** «9+» вместо больших чисел — для значков-счётчиков */
export function formatUnread(count: number) {
  return count > 9 ? "9+" : String(count);
}
