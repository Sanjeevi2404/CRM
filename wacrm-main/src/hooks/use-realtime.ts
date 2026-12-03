"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Message, Conversation } from "@/types";
import type { RealtimeChannel } from "@supabase/supabase-js";

interface RealtimeEvent<T> {
  eventType: "INSERT" | "UPDATE" | "DELETE";
  new: T;
  old: Partial<T>;
}

interface UseRealtimeOptions {
  channelName: string;
  onMessageEvent?: (event: RealtimeEvent<Message>) => void;
  onConversationEvent?: (event: RealtimeEvent<Conversation>) => void;
  enabled?: boolean;
}

export function useRealtime({
  channelName,
  onMessageEvent,
  onConversationEvent,
  enabled = true,
}: UseRealtimeOptions) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  // Store latest callbacks in refs to avoid re-subscribing when the
  // parent re-renders with fresh closures.
  const onMessageRef = useRef(onMessageEvent);
  const onConversationRef = useRef(onConversationEvent);
  useEffect(() => {
    onMessageRef.current = onMessageEvent;
    onConversationRef.current = onConversationEvent;
  });

  // Track timestamps and seen message IDs for local PostgreSQL polling
  const lastMessageTimeRef = useRef<string>(
    new Date(Date.now() - 5000).toISOString()
  );
  const lastConvTimeRef = useRef<string>(
    new Date(Date.now() - 5000).toISOString()
  );
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const isPollingRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    const supabase = createClient();

    // 1. Supabase Realtime channel subscription (for remote Supabase / WebSocket)
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        (payload) => {
          onMessageRef.current?.({
            eventType: payload.eventType as RealtimeEvent<Message>["eventType"],
            new: payload.new as Message,
            old: payload.old as Partial<Message>,
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        (payload) => {
          onConversationRef.current?.({
            eventType: payload.eventType as RealtimeEvent<Conversation>["eventType"],
            new: payload.new as Conversation,
            old: payload.old as Partial<Conversation>,
          });
        }
      )
      .subscribe((status) => {
        setIsConnected(status === "SUBSCRIBED");
      });

    channelRef.current = channel;

    // 2. Local PostgreSQL polling fallback:
    // Ensures real-time message and conversation updates work locally where
    // remote Supabase WebSockets are absent.
    const pollUpdates = async () => {
      if (isPollingRef.current) return;
      isPollingRef.current = true;

      try {
        // Query new incoming / outgoing messages
        const { data: newMsgs } = await supabase
          .from("messages")
          .select("*")
          .gt("created_at", lastMessageTimeRef.current)
          .order("created_at", { ascending: true });

        if (newMsgs && Array.isArray(newMsgs) && newMsgs.length > 0) {
          for (const msg of newMsgs as Message[]) {
            if (msg.created_at > lastMessageTimeRef.current) {
              lastMessageTimeRef.current = msg.created_at;
            }
            if (!seenMessageIdsRef.current.has(msg.id)) {
              seenMessageIdsRef.current.add(msg.id);
              onMessageRef.current?.({
                eventType: "INSERT",
                new: msg,
                old: {},
              });
            }
          }
          // Bound seenMessageIds size
          if (seenMessageIdsRef.current.size > 2000) {
            const arr = Array.from(seenMessageIdsRef.current).slice(-1000);
            seenMessageIdsRef.current = new Set(arr);
          }
        }


        // Query updated conversations (for previews, badges, assignment, status)
        const { data: updatedConvs } = await supabase
          .from("conversations")
          .select("*")
          .gt("updated_at", lastConvTimeRef.current)
          .order("updated_at", { ascending: true });

        if (updatedConvs && Array.isArray(updatedConvs) && updatedConvs.length > 0) {
          for (const conv of updatedConvs as Conversation[]) {
            if (conv.updated_at && conv.updated_at > lastConvTimeRef.current) {
              lastConvTimeRef.current = conv.updated_at;
            }
            onConversationRef.current?.({
              eventType: "UPDATE",
              new: conv,
              old: {},
            });
          }
        }

        setIsConnected(true);
      } catch {
        // Network or server blip: best-effort, continue on next tick
      } finally {
        isPollingRef.current = false;
      }
    };

    // Run poll every 1500ms
    const intervalId = setInterval(() => {
      // If tab is hidden, reduce poll frequency to save resources
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      pollUpdates();
    }, 1500);

    // Immediate poll when user switches back to tab
    const handleVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        pollUpdates();
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("visibilitychange", handleVisibility);
    }

    return () => {
      clearInterval(intervalId);
      if (typeof window !== "undefined") {
        window.removeEventListener("visibilitychange", handleVisibility);
      }
      supabase.removeChannel(channel);
      channelRef.current = null;
      setIsConnected(false);
    };
  }, [channelName, enabled]);

  const unsubscribe = useCallback(() => {
    if (channelRef.current) {
      const supabase = createClient();
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
      setIsConnected(false);
    }
  }, []);

  return { isConnected, unsubscribe };
}
