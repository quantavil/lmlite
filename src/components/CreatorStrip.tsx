import { useRef, useState } from "preact/hooks";
import { logoUrl } from "./CreatorLogo";

interface Props { creators: string[]; value: string | null; onChange: (c: string | null) => void }

// Horizontal strip of creator logos. Name appears on hover/focus; no logo = text pill.
export function CreatorStrip({ creators, value, onChange }: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ name: string; x: number; y: number } | null>(null);

  const show = (e: Event, name: string) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTip({ name, x: r.left + r.width / 2, y: r.bottom + 8 });
  };
  const hide = () => setTip(null);
  const nudge = (dir: number) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.7 });

  return (
    <div class="creators" role="group" aria-label="Creator">
      <button type="button" class="pill" aria-pressed={value === null} onClick={() => onChange(null)}>All</button>
      <button type="button" class="arrow prev" aria-label="Scroll creators left" onClick={() => nudge(-1)} />
      <div class="rail" ref={rail} onScroll={hide}>
        {creators.map((c) => {
          const url = logoUrl(c);
          return (
            <button type="button" key={c} class={url ? "tile" : "pill"} aria-label={c} aria-pressed={value === c}
              onClick={() => onChange(value === c ? null : c)}
              onPointerEnter={(e) => show(e, c)} onPointerLeave={hide} onFocus={(e) => show(e, c)} onBlur={hide}>
              {url ? <img src={url} alt="" width="28" height="28" /> : c}
            </button>
          );
        })}
      </div>
      <button type="button" class="arrow next" aria-label="Scroll creators right" onClick={() => nudge(1)} />
      {tip && <div class="tip" role="tooltip" style={{ left: `${tip.x}px`, top: `${tip.y}px` }}>{tip.name}</div>}
    </div>
  );
}
