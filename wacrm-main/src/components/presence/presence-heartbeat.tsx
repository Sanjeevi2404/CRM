"use client";

import { useEffect, useRef } from "react";

import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { HEARTBEAT_MS, IDLE_AFTER_MS, type StoredPresence } from "@/lib/presence";

/**
 * PresenceHeartbeat — headless. Mount ONCE per signed-in dashboard tab
 * (in the dashboard shell, below the auth gate). Reports this tab's
 * presence to the `member_presence` table via the `touch_presence` RPC
 * roughly every HEARTBEAT_MS.
 *
 * The client only ever reports 'online' or 'away':
 *   - 'away'   when the tab is hidden, or no user input for IDLE_AFTER_MS
 *   - 'online' otherwise
 * It keeps heartbeating while away (so the row stays fresh, i.e. not
 * offline). When the tab closes the beats simply stop and viewers derive
 * 'offline' from staleness — no unreliable unload write needed.
 */
const VISIBLE_TAB_KEY = "wacrm_presence_visible_at";

export function PresenceHeartbeat() {
  const { accountId } = useAuth();

  // 0 = "never recorded"; set on mount so we don't read the clock during
  // render (impure). Until the effect runs the tab counts as active.
  const lastActivityRef = useRef<number>(0);

  useEffect(() => {
    // Hold off until the account is known. Beating during the brief
    // window on a fresh signup — authed but profile/account row not yet
    // created — would make touch_presence raise "No account for caller"
    // and log a spurious error. The effect re-runs once accountId lands.
    if (!accountId) return;

    const supabase = createClient();
    let cancelled = false;
    let lastBeatAt = 0;
    let lastReportedStatus: StoredPresence | null = null;
    lastActivityRef.current = Date.now();

    const recordVisibleActive = (now: number) => {
      try {
        localStorage.setItem(VISIBLE_TAB_KEY, String(now));
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    };

    const hasOtherActiveVisibleTab = (now: number): boolean => {
      try {
        const raw = Number(localStorage.getItem(VISIBLE_TAB_KEY) || 0);
        return Number.isFinite(raw) && now - raw < HEARTBEAT_MS + 15_000;
      } catch {
        return false;
      }
    };

    const currentStatus = (now = Date.now()): StoredPresence => {
      if (typeof document !== "undefined" && document.hidden) return "away";
      if (now - lastActivityRef.current > IDLE_AFTER_MS) return "away";
      return "online";
    };

    const beat = async () => {
      if (cancelled) return;
      // Coalesce bursts: a tab refocus fires visibilitychange AND focus
      // together, so skip a beat within 1s of the last to avoid two RPCs
      // in the same frame. The 30s interval is never affected.
      const t = Date.now();
      if (t - lastBeatAt < 1_000) return;

      const status = currentStatus(t);
      if (status === "online") {
        recordVisibleActive(t);
      } else if (
        typeof document !== "undefined" &&
        document.hidden &&
        hasOtherActiveVisibleTab(t)
      ) {
        // Another open CRM tab is currently visible and active — don't
        // overwrite its 'online' presence with 'away' from this background tab.
        return;
      }

      lastBeatAt = t;
      lastReportedStatus = status;
      try {
        const { error } = await supabase.rpc("touch_presence", {
          p_status: status,
        });
        if (error && !cancelled) {
          // Non-fatal: presence is best-effort. Use warn so dev overlay doesn't block UI.
          console.warn("[PresenceHeartbeat] touch_presence:", error.message);
        }
      } catch {
        // Non-fatal network drop or aborted fetch
      }
    };

    const markActive = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      if (typeof document !== "undefined" && !document.hidden) {
        recordVisibleActive(now);
        if (lastReportedStatus === "away") {
          void beat();
        }
      }
    };

    // Activity listeners. `passive` so we never block scroll/input.
    const activityEvents: (keyof DocumentEventMap)[] = [
      "mousemove",
      "keydown",
      "pointerdown",
      "scroll",
    ];
    activityEvents.forEach((e) =>
      document.addEventListener(e, markActive, { passive: true }),
    );

    // Returning to the tab should beat immediately so a member flips
    // back to online without a 30s wait. The debounce in beat() absorbs
    // the visibilitychange + focus double-fire.
    const onReturn = () => {
      if (!document.hidden) markActive();
      void beat();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);

    void beat();
    const interval = setInterval(() => void beat(), HEARTBEAT_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
      activityEvents.forEach((e) =>
        document.removeEventListener(e, markActive),
      );
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [accountId]);

  return null;
}
