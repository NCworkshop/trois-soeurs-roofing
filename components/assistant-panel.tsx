"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { applyAssistantUi, type UiCommand } from "@/components/assistant-ui";
import { nearBottom, shouldAutoScroll } from "@/lib/assistant/scroll";
import { withBasePath } from "@/lib/base-path";
import { useLocale, useT } from "@/lib/i18n/client";

type Phase = "closed" | "idle" | "connecting" | "listening" | "speaking" | "thinking";

type Card = { id: string; summary: string };

type StatusPayload = { ready?: boolean; storeTranscripts?: boolean };

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4">
      <path
        fill="currentColor"
        d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"
      />
    </svg>
  );
}

export function AssistantPanel() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null);
  const [storeTranscripts, setStoreTranscripts] = useState(false);
  const [mode, setMode] = useState<"hands" | "push">("hands");
  const [phase, setPhase] = useState<Phase>("idle");
  const [lines, setLines] = useState<Array<{ role: "user" | "assistant"; text: string }>>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [error, setError] = useState("");
  const peer = useRef<RTCPeerConnection | null>(null);
  const channel = useRef<RTCDataChannel | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const speaker = useRef<HTMLAudioElement | null>(null);
  const queue = useRef(Promise.resolve());
  const userBuffer = useRef("");
  const assistantBuffer = useRef("");
  const transcriptRef = useRef<HTMLDivElement>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const pinnedToBottom = useRef(true);

  useEffect(() => {
    let cancelled = false;

    void fetch(withBasePath("/api/assistant/status"))
      .then((response) => response.json())
      .then((body: StatusPayload) => {
        if (cancelled) return;
        setReady(Boolean(body.ready));
        setStoreTranscripts(Boolean(body.storeTranscripts));
      })
      .catch(() => {
        if (!cancelled) setReady(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function stop() {
    void persist("user", userBuffer.current);
    void persist("assistant", assistantBuffer.current);
    channel.current?.close();
    peer.current?.close();
    mic.current?.getTracks().forEach((track) => track.stop());
    channel.current = null;
    peer.current = null;
    mic.current = null;
    setPhase("idle");
  }

  useEffect(() => {
    return () => {
      channel.current?.close();
      peer.current?.close();
      mic.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function setTracks(enabled: boolean) {
    mic.current?.getAudioTracks().forEach((track) => {
      track.enabled = enabled;
    });
  }

  async function persist(role: "user" | "assistant", text: string) {
    if (!storeTranscripts || !text.trim()) return;

    await fetch(withBasePath("/api/assistant/transcript"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, text }),
    });
  }

  function appendDelta(role: "user" | "assistant", delta: string) {
    const buffer = role === "user" ? userBuffer : assistantBuffer;
    buffer.current += delta;
    setLines((current) => {
      const next = [...current];
      const last = next[next.length - 1];

      if (last?.role === role) next[next.length - 1] = { role, text: buffer.current };
      else next.push({ role, text: buffer.current });

      return next.slice(-12);
    });
  }

  function followUi(ui: UiCommand | undefined) {
    if (!ui) return;
    applyAssistantUi(ui, (path) => router.push(path));
  }

  async function runTool(name: string, args: unknown, callId: string) {
    setPhase("thinking");
    const response = await fetch(withBasePath("/api/assistant/tool"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, arguments: args }),
    });
    const result = (await response.json()) as { status?: string; summary?: string; confirmationId?: string; ui?: UiCommand };
    followUi(result.ui);

    if (result.status === "needs_confirmation" && result.confirmationId && result.summary) {
      setCards((current) => [...current, { id: result.confirmationId as string, summary: result.summary as string }]);
    }

    if (result.status === "confirmed" || result.status === "cancelled") {
      setCards((current) => current.filter((card) => card.id !== result.confirmationId));
    }

    const socket = channel.current;

    if (socket?.readyState === "open") {
      socket.send(
        JSON.stringify({
          type: "response.item.create",
          event_id: `tool_${callId}`,
          item: { type: "function_call_output", call_id: callId, output: JSON.stringify(result) },
        }),
      );
      socket.send(JSON.stringify({ type: "response.create", event_id: `cont_${callId}` }));
    }

    setPhase(mode === "hands" ? "listening" : "idle");
  }

  function onEvent(raw: string) {
    let event: { type?: string; delta?: string; event?: { type?: string; item?: { type?: string; name?: string; arguments?: string; call_id?: string } } };

    try {
      event = JSON.parse(raw) as typeof event;
    } catch {
      return;
    }

    if (event.type === "session.input_transcript.delta" && event.delta) appendDelta("user", event.delta);
    if (event.type === "session.output_transcript.delta" && event.delta) {
      setPhase("speaking");
      appendDelta("assistant", event.delta);
    }
    if (event.type === "session.delegation.created") setPhase("thinking");

    const nested = event.type === "response.event" ? event.event : undefined;
    const item = nested?.type === "response.output_item.done" ? nested.item : undefined;

    if (item?.type === "function_call" && item.name && item.call_id) {
      let args: unknown = {};

      try {
        args = item.arguments ? (JSON.parse(item.arguments) as unknown) : {};
      } catch {
        args = {};
      }

      const callId = item.call_id;
      const name = item.name;
      queue.current = queue.current.then(() => runTool(name, args, callId));
    }
  }

  async function connect() {
    setError("");
    setPhase("connecting");
    userBuffer.current = "";
    assistantBuffer.current = "";

    try {
      const connection = new RTCPeerConnection();
      peer.current = connection;
      connection.addEventListener("track", (event) => {
        if (!speaker.current) speaker.current = new Audio();
        speaker.current.srcObject = new MediaStream([event.track]);
        void speaker.current.play().catch(() => undefined);
      });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mic.current = stream;
      stream.getAudioTracks().forEach((track) => {
        track.enabled = mode === "hands";
        connection.addTrack(track, stream);
      });
      const events = connection.createDataChannel("oai-events");
      channel.current = events;
      events.addEventListener("message", (message) => onEvent(String(message.data)));
      const offer = await connection.createOffer();
      await connection.setLocalDescription(offer);
      await new Promise<void>((resolve) => {
        const finish = () => resolve();

        if (connection.iceGatheringState === "complete") {
          finish();
          return;
        }

        const timer = window.setTimeout(finish, 2000);
        connection.addEventListener("icegatheringstatechange", () => {
          if (connection.iceGatheringState === "complete") {
            window.clearTimeout(timer);
            finish();
          }
        });
      });
      const response = await fetch(withBasePath("/api/assistant/session"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sdp: connection.localDescription?.sdp ?? "" }),
      });

      if (!response.ok) {
        stop();
        setError(t("assistant.failed"));
        return;
      }

      const payload = (await response.json()) as { sdp?: string };

      if (!payload.sdp) {
        stop();
        setError(t("assistant.failed"));
        return;
      }

      await connection.setRemoteDescription({ type: "answer", sdp: payload.sdp });
      setPhase(mode === "hands" ? "listening" : "idle");
    } catch {
      stop();
      setError(t("assistant.micDenied"));
    }
  }

  async function confirm(id: string) {
    const response = await fetch(withBasePath("/api/assistant/confirm"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmationId: id }),
    });
    const result = (await response.json()) as { summary?: string; ui?: UiCommand };
    followUi(result.ui);
    setCards((current) => current.filter((card) => card.id !== id));
    channel.current?.send(
      JSON.stringify({
        type: "session.commentary.append",
        event_id: `screen_${id}`,
        delegation_id: null,
        content: result.summary ?? "",
      }),
    );
  }

  async function cancel(id: string) {
    await fetch(withBasePath("/api/assistant/tool"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "cancel_pending", arguments: { confirmationId: id } }),
    });
    setCards((current) => current.filter((card) => card.id !== id));
  }

  function onTranscriptScroll() {
    const box = transcriptRef.current;
    if (!box) return;
    pinnedToBottom.current = nearBottom(box.scrollTop, box.scrollHeight, box.clientHeight);
  }

  useEffect(() => {
    if (!open) return;
    const box = transcriptRef.current;
    const end = transcriptEndRef.current;
    if (!box || !end) return;
    const latestRole = lines.at(-1)?.role ?? null;
    if (!shouldAutoScroll({ nearBottom: pinnedToBottom.current, latestRole })) return;
    if (latestRole === "user") pinnedToBottom.current = true;
    box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, [open, lines, cards, error, ready]);

  function speakGreeting() {
    const greeting = t("assistant.greeting");

    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    const utterance = new SpeechSynthesisUtterance(greeting);
    utterance.lang = locale === "en" ? "en-CA" : "fr-CA";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  const label =
    phase === "connecting"
      ? t("assistant.connecting")
      : phase === "listening"
        ? t("assistant.listening")
        : phase === "speaking"
          ? t("assistant.speaking")
          : phase === "thinking"
            ? t("assistant.thinking")
            : t("assistant.idle");

  return (
    <div className="no-print fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3">
      {open ? (
        <section className="w-[min(24rem,calc(100vw-2rem))] rounded-md border border-line bg-card p-4 shadow-lg">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{t("assistant.title")}</h2>
            <button type="button" className="text-sm text-copper" onClick={() => { window.speechSynthesis?.cancel(); stop(); setOpen(false); }}>
              {t("assistant.close")}
            </button>
          </div>
          <div ref={transcriptRef} onScroll={onTranscriptScroll} className="mt-3 max-h-64 overflow-y-auto text-sm">
            <p>{t("assistant.greeting")}</p>
            {ready === false ? <p className="mt-2 text-ink-soft">{t("assistant.greetingHint")}</p> : null}
            <p className="mt-2 text-ink-soft" role="status">
              {label}
            </p>
            {error ? <p className="mt-2 text-copper">{error}</p> : null}
            <ul className="mt-3 space-y-2">
              {lines.map((line, index) => (
                <li key={`${line.role}-${index}`} className={line.role === "user" ? "text-ink" : "text-ink-soft"}>
                  {line.text}
                </li>
              ))}
            </ul>
            {cards.map((card) => (
              <div key={card.id} className="mt-3 rounded-md border border-line bg-paper p-3">
                <p className="font-medium">{t("assistant.confirmTitle")}</p>
                <p className="mt-1">{card.summary}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" className="rounded-md bg-copper px-3 py-1 text-white" onClick={() => void confirm(card.id)}>
                    {t("assistant.confirm")}
                  </button>
                  <button type="button" className="rounded-md border border-line px-3 py-1" onClick={() => void cancel(card.id)}>
                    {t("assistant.cancel")}
                  </button>
                </div>
              </div>
            ))}
            <div ref={transcriptEndRef} />
          </div>
          <div className="mt-3 flex gap-2 text-sm">
            <button
              type="button"
              className={`rounded-full px-3 py-1 ${mode === "push" ? "bg-copper text-white" : "bg-paper"}`}
              onClick={() => { setMode("push"); setTracks(false); }}
            >
              {t("assistant.push")}
            </button>
            <button
              type="button"
              className={`rounded-full px-3 py-1 ${mode === "hands" ? "bg-copper text-white" : "bg-paper"}`}
              onClick={() => { setMode("hands"); setTracks(true); if (peer.current) setPhase("listening"); }}
            >
              {t("assistant.handsFree")}
            </button>
          </div>
          <div className="mt-4 flex gap-2">
            {peer.current ? (
              <button type="button" className="rounded-md border border-line px-3 py-2 text-sm" onClick={stop}>
                {t("assistant.close")}
              </button>
            ) : (
              <button
                type="button"
                disabled={ready === false}
                className="inline-flex items-center gap-2 rounded-md bg-copper px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                aria-label={t("assistant.mic")}
                onClick={() => void connect()}
              >
                <MicIcon />
                {t("assistant.mic")}
              </button>
            )}
            {mode === "push" && peer.current ? (
              <button
                type="button"
                className="rounded-md border border-line px-3 py-2 text-sm"
                onPointerDown={() => { setTracks(true); setPhase("listening"); }}
                onPointerUp={() => {
                  setTracks(false);
                  void persist("user", userBuffer.current);
                  void persist("assistant", assistantBuffer.current);
                }}
                onPointerLeave={() => setTracks(false)}
              >
                {t("assistant.hold")}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-full bg-copper px-4 py-3 text-sm font-semibold text-white shadow"
        aria-expanded={open}
        aria-label={t("assistant.mic")}
        onClick={() => {
          if (open) {
            window.speechSynthesis?.cancel();
            setOpen(false);
            return;
          }

          pinnedToBottom.current = true;
          speakGreeting();
          setOpen(true);
        }}
      >
        <MicIcon />
        {t("assistant.mic")}
      </button>
    </div>
  );
}
