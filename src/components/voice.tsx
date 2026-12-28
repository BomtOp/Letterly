"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, MicOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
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

/** Browser SpeechRecognition dictation. Note: browsers like Chrome send audio to their speech service (e.g. Google). */
export function VoiceButton({ onText, disabled }: { onText: (text: string) => void; disabled?: boolean }) {
  const supported = useSyncExternalStore(() => () => {}, () => !!getRecognition(), () => false);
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
    rec.lang = "en-IN";
    rec.onresult = (e) => {
      let chunk = "";
      for (let i = 0; i < e.results.length; i++) {
        if (e.results[i].isFinal) chunk += `${e.results[i][0].transcript} `;
      }
      if (chunk.trim()) onTextRef.current(chunk.trim());
    };
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === "not-allowed") toast.error("Allow microphone access in your browser to dictate.");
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
    <Button
      type="button"
      size="sm"
      variant={listening ? "lead" : "plain"}
      disabled={disabled}
      onClick={toggle}
      aria-pressed={listening}
      aria-label={listening ? "Stop dictating" : "Dictate with microphone (browser sends audio to its speech service, e.g. Google in Chrome)"}
      title={listening ? "Stop dictating" : "Dictate with microphone — your browser may send audio to its speech service (e.g. Google in Chrome)"}
    >
      {listening ? <MicOff aria-hidden className="motion-safe:animate-pulse" /> : <Mic aria-hidden />}
      <span className="max-sm:sr-only">{listening ? "Listening…" : "Speak"}</span>
    </Button>
  );
}
