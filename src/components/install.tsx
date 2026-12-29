"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";
import { Button } from "./ui/button";

type Offer = Event & { prompt: () => Promise<unknown> };
const never = () => () => {};
const running = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const kind = () => (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1) ? "apple" : /Android/.test(navigator.userAgent) ? "android" : "computer");
/** Puts letterly beside the phone's other apps. Nothing to download: it is the same website, opened without the browser around it. */
export function InstallCard() {
  const inside = useSyncExternalStore(never, running, () => true), on = useSyncExternalStore(never, kind, () => "computer");
  const [offer, setOffer] = useState<Offer | null>(null);
  useEffect(() => { const keep = (e: Event) => { e.preventDefault(); setOffer(e as Offer); }; addEventListener("beforeinstallprompt", keep); return () => removeEventListener("beforeinstallprompt", keep); }, []);
  if (inside) return null;
  return (
    <section className="panel p-6"><h2 className="text-[25px]">Letterly on your phone</h2>
      {offer ? <><p className="mb-4 mt-1 text-mute">Opens from its own icon, without the browser around it.</p><Button variant="solid" onClick={() => void offer.prompt().finally(() => setOffer(null))}><Smartphone aria-hidden />Add it to this device</Button></>
        : <p className="mt-1 text-mute">{on === "apple" ? "Open letterly in Safari, press the Share button, then “Add to Home Screen”." : on === "android" ? "Open letterly in Chrome, press the three dots, then “Add to Home screen”." : "Open letterly on your phone. On an iPhone use Safari: press Share, then “Add to Home Screen”. On Android use Chrome: press the three dots, then “Add to Home screen”."}</p>}
    </section>
  );
}
