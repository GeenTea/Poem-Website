"use client";

import { useCallback, useEffect, useState } from "react";
import { NOTIFICATIONS_CHANGED_EVENT, notificationsApi } from "@/lib/notifications-api";

const POLL_INTERVAL_MS = 30_000;

/**
 * Unread notification count. Polls every 30s (only while the tab is visible),
 * on tab focus, and on NOTIFICATIONS_CHANGED_EVENT (e.g. after "mark all read").
 */
export function useUnreadCount() {
  const [count, setCount] = useState(0);

  const refresh = useCallback(() => {
    notificationsApi
      .unreadCount()
      .then(setCount)
      .catch(() => {}); // offline or session expired: keep the old number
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

/** "9+" instead of large numbers, for badges */
export function formatUnread(count: number) {
  return count > 9 ? "9+" : String(count);
}
