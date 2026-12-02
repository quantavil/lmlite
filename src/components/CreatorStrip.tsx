import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { logoUrl } from "./CreatorLogo";

interface Props { creators: string[]; value: string | null; onChange: (c: string | null) => void }
interface Tip { name: string; x: number; top: number; bottom: number }

// Horizontal strip of creator logos. Name appears above on hover/focus/touch; no logo = text pill.
export function CreatorStrip({ creators, value, onChange }: Props) {
  const [tip, setTip] = useState<Tip | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  const show = (e: Event, name: string) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setLeft(null);
    setTip({ name, x: r.left + r.width / 2, top: r.top, bottom: r.bottom });
  };
  const hide = () => setTip(null);

  useLayoutEffect(() => {
    if (!tip || !tipRef.current) return;
    const half = tipRef.current.offsetWidth / 2;
    const min = 12 + half;
    const max = Math.max(min, window.innerWidth - 12 - half);
    setLeft(Math.min(max, Math.max(min, tip.x)));
  }, [tip]);

  useEffect(() => {
    if (!tip) return;
    const onOutside = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) hide();
    };
    window.addEventListener("scroll", hide, { passive: true, capture: true });
    window.addEventListener("pointerdown", onOutside, { passive: true });
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("pointerdown", onOutside);
    };
  }, [tip]);

  const placeAbove = tip ? tip.top >= 48 : true;

  return (
    <div class="creators" ref={wrapRef} role="group" aria-label="Creator">
      <button type="button" class="pill" aria-pressed={value === null} onClick={() => onChange(null)}>All</button>
      <div class="rail" onScroll={hide}>
        {creators.map((c) => {
          const url = logoUrl(c);
          return (
            <button type="button" key={c} class={url ? "tile" : "pill"} aria-label={c} aria-pressed={value === c}
              onClick={() => onChange(value === c ? null : c)}
              onPointerEnter={(e) => show(e, c)} onPointerLeave={hide}
              onPointerDown={(e) => e.pointerType === "touch" && show(e, c)}
              onFocus={(e) => show(e, c)} onBlur={hide}>
              {url ? <img src={url} alt="" width="28" height="28" /> : c}
            </button>
          );
        })}
      </div>
      {tip && (
        <div ref={tipRef} class={`tip${placeAbove ? " above" : ""}`} role="tooltip"
          style={placeAbove
            ? { left: `${left ?? tip.x}px`, bottom: `${window.innerHeight - tip.top + 8}px` }
            : { left: `${left ?? tip.x}px`, top: `${tip.bottom + 8}px` }}>
          {tip.name}
        </div>
      )}
    </div>
  );
}
