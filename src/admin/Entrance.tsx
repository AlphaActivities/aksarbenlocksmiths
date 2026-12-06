import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
let introStarted = false;

// Timing and measured logo flight follow Missy's read-only 232babd reference.
export default function Entrance({ attention }: { attention: number | null }) {
  const logo = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState(() => {
    if (introStarted) return "done";
    try { return sessionStorage.getItem("c1-intro-viewed") ? "done" : "welcome"; }
    catch { return "welcome"; }
  });
  const complete = useRef(false);
  const [visible, setVisible] = useState(true);
  const flightAnimation = useRef<Animation | null>(null);
  const initiallyDone = useRef(phase === "done");
  const [greeted, setGreeted] = useState(false);
  const [dateLabel] = useState(() => new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date()));
  const finished = phase === "done";
  useEffect(() => {
    if (initiallyDone.current || finished) return;
    introStarted = true;
    try { sessionStorage.setItem("c1-intro-viewed", "1"); }
    catch { /* Remember the introduction in memory when storage is unavailable. */ }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase("done");
      return;
    }
    const greeting = setTimeout(() => setGreeted(true), 850);
    const departure = setTimeout(() => setPhase("depart"), 3540);
    const flight = setTimeout(() => {
      const destination = Array.from(document.querySelectorAll("[data-brand-target]"))
        .find(element => element.getBoundingClientRect().width)
        ?.getBoundingClientRect();
      const origin = logo.current?.getBoundingClientRect();
      if (destination && origin) {
        flightAnimation.current = logo.current?.animate(
          [
            { transform: "translate(0,0) scale(1)", offset: 0 },
            {
              transform: `translate(${destination.x + destination.width / 2 - origin.x - origin.width / 2}px,${destination.y + destination.height / 2 - origin.y - origin.height / 2}px) scale(${destination.width / origin.width})`,
              offset: 1,
            },
          ],
          {
            duration: 1060,
            fill: "forwards",
            easing: "cubic-bezier(.33,0,.18,1)",
          },
        ) ?? null;
      }
      setPhase("fly");
    }, 4000);
    const fade = setTimeout(() => setPhase("fade"), 5060);
    const finish = setTimeout(() => setPhase("done"), 5380);
    return () => {
      clearTimeout(greeting);
      clearTimeout(departure);
      clearTimeout(flight);
      clearTimeout(fade);
      clearTimeout(finish);
      flightAnimation.current?.cancel();
      flightAnimation.current = null;
    };
  }, [finished]);
  useEffect(() => {
    if (phase === "done" && !complete.current) {
      complete.current = true;
      document.documentElement.dataset.c1Ready = "true";
      setVisible(false);
    }
  }, [phase]);
  const skip = () => {
    flightAnimation.current?.cancel();
    flightAnimation.current = null;
    setPhase("done");
  };
  if (phase === "done" || !visible) return null;
  return (
    <div
      className={`c1-entrance ${phase}`}
      role="status"
      aria-label="Opening your private callback queue"
    >
      <div className="c1-launch-logo" ref={logo}>
        <img src="/images/shield-logo.webp" alt="" />
        <span aria-hidden="true" />
      </div>
      <div className="c1-intro-copy-layer">
        <p className="c1-greeting">Welcome to Aksarben</p>
        {greeted && attention !== null && attention > 0 && (
          <span className="c1-launch-bell">
            <span className="c1-launch-bell-icon"><Bell size={26} aria-hidden="true" /><span className="c1-launch-bell-count">{attention > 99 ? '99+' : attention}</span></span><span className="c1-launch-bell-message">{attention} active notification{attention === 1 ? '' : 's'}</span>
          </span>
        )}
        <div className="c1-launch-copy">
          <span className="c1-ring" aria-hidden="true" />
          <p>
            Entering your
            <br />
            callback dashboard
          </p>
          <p className="c1-typed-date">{dateLabel}</p>
        </div>
        <button type="button" className="c1-skip-intro" onClick={skip}>
          Skip introduction
        </button>
      </div>
    </div>
  );
}
