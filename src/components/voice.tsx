"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, MicOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const can = () => !!getRecognition();
export function Spoken() {
  const on = useSyncExternalStore(() => () => {}, can, () => false);
  return on && <p className="text-[13px] leading-snug text-mute">When you speak, your browser may send the sound to its maker, such as Google in Chrome, to turn it into words.</p>;
}

/** Dictation by the browser. Chrome sends the sound to Google to turn it into words, which `Spoken` says beside it. */
const TONGUES = [["en-IN", "English"], ["te-IN", "తెలుగు"], ["hi-IN", "हिन्दी"]] as const, TONGUE = "letterly-speech";
export function VoiceButton({ onText, disabled, size = "sm" }: { onText: (text: string) => void; disabled?: boolean; size?: "sm" | "md" }) {
  const [tongue, setTongue] = useState<string>("en-IN");
  useEffect(() => { const t = setTimeout(() => { try { const kept = localStorage.getItem(TONGUE); if (TONGUES.some(([k]) => k === kept)) setTongue(kept!); } catch { /* English then. */ } }); return () => clearTimeout(t); }, []);
  const supported = useSyncExternalStore(() => () => {}, can, () => false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => { onTextRef.current = onText; });

  useEffect(() => () => { recRef.current?.stop(); }, []);

  if (!supported) return null;

  const toggle = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = getRecognition();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = tongue;
    rec.onresult = (e) => {
      let chunk = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) chunk += `${e.results[i][0].transcript} `;
      }
      if (chunk.trim()) onTextRef.current(chunk.trim());
    };
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === "not-allowed") toast.error("Allow microphone access in your browser to dictate.");
      else if (e.error === "language-not-supported") toast.error("This browser can't listen in that language. Try English, or Chrome.");
      else if (e.error === "network" || e.error === "service-not-allowed") toast.error("This browser's listening service isn't answering. Type it instead, or try Chrome.");
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5">
    <Button
      type="button"
      size={size}
      variant={listening ? "lead" : "plain"}
      disabled={disabled}
      onClick={toggle}
      aria-pressed={listening}
      aria-label={listening ? "Stop dictating" : "Speak instead of typing"}
    >
      {listening ? <MicOff aria-hidden className="motion-safe:animate-pulse" /> : <Mic aria-hidden />}
      <span className="max-sm:sr-only">{listening ? "Listening…" : "Speak"}</span>
    </Button>
    <select aria-label="Language you speak" value={tongue} disabled={disabled || listening} onChange={(e) => { setTongue(e.target.value); try { localStorage.setItem(TONGUE, e.target.value); } catch { /* Kept for now only. */ } }} className={cn("rounded-[11px] border-2 border-ink bg-surface px-1.5 text-[13px] font-semibold text-ink disabled:opacity-45", size === "md" ? "h-10" : "h-8.5")}>{TONGUES.map(([k, l]) => <option key={k} value={k} lang={k}>{l}</option>)}</select>
    </span>
  );
}
