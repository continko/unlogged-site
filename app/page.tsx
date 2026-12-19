"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  Send,
  Loader2,
  SkipForward,
  MessageSquare,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  ShieldCheck,
} from "lucide-react";

type ChatStatus = "idle" | "searching" | "connected" | "ended";

type Message = {
  id: string;
  sender: "me" | "stranger" | "system";
  text: string;
  timestamp: string;
};

type PresenceMeta = {
  clientId: string;
  status: "idle" | "searching" | "chatting";
  joinedAt: number;
  country: string | null;
};

function countryCodeToFlag(code: string | null) {
  if (!code || code.length !== 2) return "🌍";
  return code
    .toUpperCase()
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));
}

function getCountryName(code: string | null) {
  if (!code || code.length !== 2) return "somewhere on Earth";
  try {
    return (
      new Intl.DisplayNames(["en"], { type: "region" }).of(
        code.toUpperCase()
      ) || code.toUpperCase()
    );
  } catch {
    return code.toUpperCase();
  }
}

function formatTime() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function playTone(kind: "connect" | "message", muted: boolean) {
  if (muted || typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    const now = ctx.currentTime;

    if (kind === "connect") {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.04, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      osc.frequency.setValueAtTime(659.25, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.035, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Ignoruj obmedzenia prehliadača pred prvou interakciou
  }
}

export default function HomePage() {
  const [status, setStatus] = useState<ChatStatus>("idle");
  const [onlineCount, setOnlineCount] = useState(0);
  const [myCountry, setMyCountry] = useState<string | null>(null);
  const [strangerCountry, setStrangerCountry] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [strangerTyping, setStrangerTyping] = useState(false);

  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [muted, setMuted] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [confirmSkip, setConfirmSkip] = useState(false);

  const clientIdRef = useRef<string>("");
  const lobbyChannelRef = useRef<RealtimeChannel | null>(null);
  const roomChannelRef = useRef<RealtimeChannel | null>(null);
  const statusRef = useRef<ChatStatus>("idle");
  const mutedRef = useRef<boolean>(false);
  const confirmSkipRef = useRef<boolean>(false);
  const confirmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const joinedQueueAtRef = useRef<number>(0);
  const myCountryRef = useRef<string | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const lastMessageSentRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isDark = theme === "dark";

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    confirmSkipRef.current = confirmSkip;
  }, [confirmSkip]);

  useEffect(() => {
    myCountryRef.current = myCountry;
  }, [myCountry]);

  useEffect(() => {
    const savedTheme = localStorage.getItem("unlogged-theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
    }
    const savedMuted = localStorage.getItem("unlogged-muted");
    if (savedMuted === "true") {
      setMuted(true);
      mutedRef.current = true;
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("unlogged-theme", next);
  };

  const toggleMuted = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    localStorage.setItem("unlogged-muted", String(next));
  };

  useEffect(() => {
    if (unreadCount > 0) {
      document.title = `(${unreadCount}) unlogged.site`;
    } else {
      document.title = "unlogged.site";
    }
  }, [unreadCount]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        setUnreadCount(0);
      }
    };
    const onFocus = () => setUnreadCount(0);

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, strangerTyping]);

  useEffect(() => {
    clientIdRef.current =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    fetch("/api/country")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.country) {
          setMyCountry(data.country);
          myCountryRef.current = data.country;
        }
      })
      .catch(() => {});
  }, []);

  const resetConfirmSkip = useCallback(() => {
    setConfirmSkip(false);
    if (confirmTimeoutRef.current) {
      clearTimeout(confirmTimeoutRef.current);
      confirmTimeoutRef.current = null;
    }
  }, []);

  const updateLobbyPresence = useCallback(
    async (newStatus: "idle" | "searching" | "chatting", joinedAt = 0) => {
      if (!lobbyChannelRef.current) return;
      await lobbyChannelRef.current.track({
        clientId: clientIdRef.current,
        status: newStatus,
        joinedAt,
        country: myCountryRef.current,
      } satisfies PresenceMeta);
    },
    []
  );

  const leaveRoom = useCallback(
    async (notifyPartner: boolean, nextStatus: ChatStatus) => {
      resetConfirmSkip();

      if (roomChannelRef.current) {
        if (notifyPartner) {
          await roomChannelRef.current.send({
            type: "broadcast",
            event: "leave",
            payload: { from: clientIdRef.current },
          });
        }
        await supabase.removeChannel(roomChannelRef.current);
        roomChannelRef.current = null;
      }

      setStrangerTyping(false);
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      setStatus(nextStatus);
      if (nextStatus === "ended") {
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            sender: "system",
            text: "You disconnected.",
            timestamp: formatTime(),
          },
        ]);
      }
    },
    [resetConfirmSkip]
  );

  const joinRoom = useCallback(
    async (roomId: string, partnerCountry: string | null) => {
      resetConfirmSkip();

      if (roomChannelRef.current) {
        await supabase.removeChannel(roomChannelRef.current);
        roomChannelRef.current = null;
      }

      setStrangerCountry(partnerCountry);
      setMessages([]);
      setStrangerTyping(false);
      setUnreadCount(0);
      setStatus("connected");
      playTone("connect", mutedRef.current);
      await updateLobbyPresence("chatting", 0);

      const room = supabase.channel(`room:${roomId}`, {
        config: { broadcast: { self: false } },
      });

      room
        .on("broadcast", { event: "hello" }, ({ payload }) => {
          if (payload?.country !== undefined) {
            setStrangerCountry(payload.country);
          }
        })
        .on("broadcast", { event: "message" }, ({ payload }) => {
          if (!payload?.text || typeof payload.text !== "string") return;
          setStrangerTyping(false);
          setMessages((prev) => [
            ...prev,
            {
              id: payload.id || `${Date.now()}-${Math.random()}`,
              sender: "stranger",
              text: payload.text.slice(0, 500),
              timestamp: formatTime(),
            },
          ]);
          playTone("message", mutedRef.current);

          if (
            document.visibilityState !== "visible" ||
            !document.hasFocus()
          ) {
            setUnreadCount((c) => c + 1);
          }
        })
        .on("broadcast", { event: "typing" }, () => {
          setStrangerTyping(true);
          if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
          }
          typingTimeoutRef.current = setTimeout(() => {
            setStrangerTyping(false);
          }, 4000);
        })
        .on("broadcast", { event: "leave" }, async () => {
          resetConfirmSkip();
          if (roomChannelRef.current) {
            await supabase.removeChannel(roomChannelRef.current);
            roomChannelRef.current = null;
          }
          setStrangerTyping(false);
          setStatus("ended");
          setMessages((prev) => [
            ...prev,
            {
              id: `sys-${Date.now()}`,
              sender: "system",
              text: "Stranger disconnected.",
              timestamp: formatTime(),
            },
          ]);
          await updateLobbyPresence("idle", 0);
        })
        .subscribe(async (state) => {
          if (state === "SUBSCRIBED") {
            await room.send({
              type: "broadcast",
              event: "hello",
              payload: { country: myCountryRef.current },
            });
            setTimeout(() => inputRef.current?.focus(), 50);
          }
        });

      roomChannelRef.current = room;
    },
    [updateLobbyPresence, resetConfirmSkip]
  );

  useEffect(() => {
    const clientId =
      clientIdRef.current ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
    clientIdRef.current = clientId;

    const lobby = supabase.channel("global-lobby", {
      config: {
        presence: { key: clientId },
        broadcast: { self: false },
      },
    });

    lobby
      .on("presence", { event: "sync" }, () => {
        const state = lobby.presenceState<PresenceMeta>();
        const users: PresenceMeta[] = [];

        Object.values(state).forEach((entries) => {
          if (entries && entries.length > 0) {
            users.push(entries[0]);
          }
        });

        setOnlineCount(users.length);

        if (statusRef.current === "searching") {
          const waiting = users
            .filter(
              (u) =>
                u.status === "searching" && u.clientId !== clientIdRef.current
            )
            .sort(
              (a, b) =>
                a.joinedAt - b.joinedAt || a.clientId.localeCompare(b.clientId)
            );

          if (waiting.length > 0) {
            const candidate = waiting[0];
            const amInitiator =
              joinedQueueAtRef.current > candidate.joinedAt ||
              (joinedQueueAtRef.current === candidate.joinedAt &&
                clientIdRef.current > candidate.clientId);

            if (amInitiator) {
              const roomId = `${Date.now()}-${Math.random()
                .toString(36)
                .slice(2, 10)}`;

              lobby.send({
                type: "broadcast",
                event: "match",
                payload: {
                  roomId,
                  from: clientIdRef.current,
                  to: candidate.clientId,
                  country: myCountryRef.current,
                },
              });

              joinRoom(roomId, candidate.country);
            }
          }
        }
      })
      .on("broadcast", { event: "match" }, ({ payload }) => {
        if (
          payload?.to === clientIdRef.current &&
          statusRef.current === "searching"
        ) {
          joinRoom(payload.roomId, payload.country ?? null);
        }
      })
      .subscribe(async (state) => {
        if (state === "SUBSCRIBED") {
          await lobby.track({
            clientId: clientIdRef.current,
            status: "idle",
            joinedAt: 0,
            country: myCountryRef.current,
          } satisfies PresenceMeta);
        }
      });

    lobbyChannelRef.current = lobby;

    return () => {
      if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
      if (roomChannelRef.current) {
        supabase.removeChannel(roomChannelRef.current);
      }
      supabase.removeChannel(lobby);
    };
  }, [joinRoom]);

  const startSearching = useCallback(async () => {
    resetConfirmSkip();
    if (roomChannelRef.current) {
      await leaveRoom(true, "searching");
    } else {
      setStatus("searching");
    }

    setMessages([]);
    setStrangerCountry(null);
    setUnreadCount(0);
    setInput("");
    const now = Date.now();
    joinedQueueAtRef.current = now;
    await updateLobbyPresence("searching", now);
  }, [leaveRoom, updateLobbyPresence, resetConfirmSkip]);

  const cancelSearching = useCallback(async () => {
    resetConfirmSkip();
    setStatus("idle");
    joinedQueueAtRef.current = 0;
    await updateLobbyPresence("idle", 0);
  }, [updateLobbyPresence, resetConfirmSkip]);

  const handleSkipAction = useCallback(async () => {
    if (statusRef.current === "connected") {
      if (!confirmSkipRef.current) {
        setConfirmSkip(true);
        if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
        confirmTimeoutRef.current = setTimeout(() => {
          setConfirmSkip(false);
        }, 3000);
        return;
      }
      await startSearching();
    } else if (statusRef.current === "searching") {
      await cancelSearching();
    } else if (statusRef.current === "ended" || statusRef.current === "idle") {
      await startSearching();
    }
  }, [startSearching, cancelSearching]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleSkipAction();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSkipAction]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== "connected" || !roomChannelRef.current) return;

    const trimmed = input.trim();
    if (!trimmed) return;

    const now = Date.now();
    if (now - lastMessageSentRef.current < 400) return;
    lastMessageSentRef.current = now;

    const text = trimmed.slice(0, 500);
    const id = `${now}-${Math.random().toString(36).slice(2, 7)}`;

    setMessages((prev) => [
      ...prev,
      {
        id,
        sender: "me",
        text,
        timestamp: formatTime(),
      },
    ]);
    setInput("");

    await roomChannelRef.current.send({
      type: "broadcast",
      event: "message",
      payload: { id, text },
    });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
    if (status !== "connected" || !roomChannelRef.current) return;

    const now = Date.now();
    if (now - lastTypingSentRef.current > 3000) {
      lastTypingSentRef.current = now;
      roomChannelRef.current.send({
        type: "broadcast",
        event: "typing",
        payload: {},
      });
    }
  };

  const myFlag = countryCodeToFlag(myCountry);
  const myCountryName = getCountryName(myCountry);
  const flag = countryCodeToFlag(strangerCountry);
  const countryName = getCountryName(strangerCountry);

  return (
    <main
      className={`min-h-dvh flex flex-col transition-colors duration-200 ${
        isDark ? "bg-zinc-950 text-zinc-100" : "bg-zinc-50 text-zinc-900"
      }`}
    >
      <header
        className={`w-full border-b px-4 py-3 flex items-center justify-between transition-colors ${
          isDark ? "border-white/10" : "border-zinc-200 bg-white/70"
        }`}
      >
        <div className="flex items-center gap-2 font-black tracking-tight text-lg">
          <MessageSquare
            size={18}
            className={isDark ? "text-purple-400" : "text-purple-600"}
          />
          <span>
            unlogged
            <span className={isDark ? "text-purple-500" : "text-purple-600"}>
              .site
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className={`flex items-center gap-2 text-xs ${
              isDark ? "text-zinc-400" : "text-zinc-600"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>
              <span
                className={`font-semibold ${
                  isDark ? "text-zinc-200" : "text-zinc-900"
                }`}
              >
                {onlineCount}
              </span>{" "}
              online
            </span>
          </div>

          <button
            onClick={toggleMuted}
            className={`p-2 rounded-lg border transition cursor-pointer ${
              isDark
                ? "border-white/10 bg-zinc-900 hover:bg-zinc-800 text-zinc-300"
                : "border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700"
            }`}
            aria-label={muted ? "Unmute sounds" : "Mute sounds"}
            title={muted ? "Unmute sounds" : "Mute sounds"}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          <button
            onClick={toggleTheme}
            className={`p-2 rounded-lg border transition cursor-pointer ${
              isDark
                ? "border-white/10 bg-zinc-900 hover:bg-zinc-800 text-zinc-300"
                : "border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700"
            }`}
            aria-label="Toggle theme"
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col max-w-2xl w-full mx-auto px-4 py-6">
        {status === "idle" ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6">
            <div className="space-y-2">
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight">
                Talk to a stranger.
              </h1>
              <p
                className={`text-sm sm:text-base max-w-md mx-auto ${
                  isDark ? "text-zinc-400" : "text-zinc-600"
                }`}
              >
                No accounts. No nicknames. No logs. Just pure 1-on-1 text chat
                that disappears the moment you leave.
              </p>
            </div>

            <button
              onClick={startSearching}
              className="px-8 py-4 rounded-2xl bg-purple-600 hover:bg-purple-500 active:scale-[0.98] text-white font-bold text-lg tracking-wide transition shadow-lg shadow-purple-900/20 cursor-pointer"
            >
              Start Chatting
            </button>

            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs ${
                isDark
                  ? "bg-zinc-900/80 border-white/10 text-zinc-300"
                  : "bg-white border-zinc-200 text-zinc-700"
              }`}
            >
              <span>{myFlag}</span>
              <span>Detected: {myCountryName}</span>
            </div>

            <p className="text-xs text-zinc-500">
              Press{" "}
              <kbd
                className={`px-1.5 py-0.5 rounded border ${
                  isDark
                    ? "bg-zinc-900 border-white/10 text-zinc-300"
                    : "bg-zinc-200 border-zinc-300 text-zinc-800"
                }`}
              >
                Esc
              </kbd>{" "}
              twice anytime to skip to the next stranger.
            </p>
          </div>
        ) : status === "searching" ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-5">
            <Loader2
              size={36}
              className={`animate-spin ${
                isDark ? "text-purple-400" : "text-purple-600"
              }`}
            />
            <div className="space-y-1">
              <p className="text-xl font-bold">Looking for a stranger...</p>
              <p className="text-xs text-zinc-500">
                Hold tight, you&apos;ll be connected in a moment.
              </p>
            </div>
            <button
              onClick={cancelSearching}
              className={`px-5 py-2.5 rounded-xl border text-sm font-medium transition cursor-pointer ${
                isDark
                  ? "bg-zinc-900 hover:bg-zinc-800 border-white/10 text-zinc-300"
                  : "bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-700"
              }`}
            >
              Cancel
            </button>
          </div>
        ) : (
          <div
            className={`flex-1 flex flex-col border rounded-2xl overflow-hidden min-h-[70vh] max-h-[82vh] transition-colors ${
              isDark
                ? "bg-zinc-900/40 border-white/10"
                : "bg-white border-zinc-200 shadow-sm"
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 transition-colors ${
                isDark
                  ? "border-white/10 bg-zinc-900/80"
                  : "border-zinc-200 bg-zinc-50"
              }`}
            >
              <p
                className={`text-sm ${
                  isDark ? "text-zinc-300" : "text-zinc-700"
                }`}
              >
                You&apos;re now talking to someone from{" "}
                <span
                  className={`font-semibold ${
                    isDark ? "text-white" : "text-zinc-950"
                  }`}
                >
                  {flag} {countryName}
                </span>
                .
              </p>

              <button
                onClick={handleSkipAction}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition shrink-0 cursor-pointer ${
                  confirmSkip
                    ? "bg-red-600 hover:bg-red-500 border-red-500 text-white"
                    : isDark
                    ? "bg-white/5 hover:bg-white/10 border-white/10 text-zinc-200"
                    : "bg-white hover:bg-zinc-100 border-zinc-300 text-zinc-800"
                }`}
                title="Click twice or press Esc twice"
              >
                <SkipForward size={13} />
                {status === "ended"
                  ? "New"
                  : confirmSkip
                  ? "Really?"
                  : "Next"}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {messages.length === 0 && status === "connected" && (
                <p className="text-center text-xs text-zinc-500 py-8">
                  Say hi and break the ice.
                </p>
              )}

              {messages.map((msg) => {
                if (msg.sender === "system") {
                  return (
                    <div
                      key={msg.id}
                      className="text-center text-xs text-zinc-500 py-2"
                    >
                      {msg.text}
                    </div>
                  );
                }

                const isMe = msg.sender === "me";
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isMe ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-sm break-words ${
                        isMe
                          ? "bg-purple-600 text-white rounded-br-sm"
                          : isDark
                          ? "bg-zinc-800 text-zinc-100 rounded-bl-sm"
                          : "bg-zinc-100 text-zinc-900 rounded-bl-sm"
                      }`}
                    >
                      {msg.text}
                    </div>
                    <span className="text-[10px] text-zinc-500 mt-1 px-1">
                      {msg.timestamp}
                    </span>
                  </div>
                );
              })}

              {strangerTyping && status === "connected" && (
                <div className="text-xs text-zinc-500 italic px-1">
                  Stranger is typing...
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {status === "connected" ? (
              <form
                onSubmit={handleSendMessage}
                className={`p-3 border-t flex items-center gap-2 transition-colors ${
                  isDark
                    ? "border-white/10 bg-zinc-900/80"
                    : "border-zinc-200 bg-zinc-50"
                }`}
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={handleInputChange}
                  maxLength={500}
                  placeholder="Type a message..."
                  className={`flex-1 border rounded-xl px-4 py-2.5 text-sm outline-none focus:border-purple-500 transition ${
                    isDark
                      ? "bg-zinc-950 border-white/10 text-zinc-100 placeholder:text-zinc-500"
                      : "bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-400"
                  }`}
                />
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="p-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white transition cursor-pointer"
                  aria-label="Send message"
                >
                  <Send size={18} />
                </button>
              </form>
            ) : (
              <div
                className={`p-3 border-t flex items-center justify-center gap-3 ${
                  isDark
                    ? "border-white/10 bg-zinc-900/80"
                    : "border-zinc-200 bg-zinc-50"
                }`}
              >
                <button
                  onClick={startSearching}
                  className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-sm font-bold transition cursor-pointer"
                >
                  Find Next Stranger
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <footer
        className={`w-full border-t px-4 py-2.5 text-xs transition-colors ${
          isDark
            ? "border-white/10 text-zinc-500"
            : "border-zinc-200 text-zinc-500 bg-white/50"
        }`}
      >
        <div className="max-w-2xl mx-auto flex items-center justify-center gap-1.5">
          <ShieldCheck size={14} className="shrink-0 opacity-75" />
          <span>Zero logs</span>
          <span className="opacity-40">·</span>
          <span>
            by{" "}
            <span className={isDark ? "text-zinc-300" : "text-zinc-700"}>
              @tomino.dev
            </span>
          </span>
        </div>
      </footer>
    </main>
  );
}