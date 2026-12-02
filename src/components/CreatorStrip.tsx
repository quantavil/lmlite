import { useState } from "preact/hooks";
import { logoUrl } from "./CreatorLogo";

interface Props { creators: string[]; value: string | null; onChange: (c: string | null) => void }

// Horizontal strip of creator logos. Name appears on hover/focus; no logo = text pill.
export function CreatorStrip({ creators, value, onChange }: Props) {
  const [tip, setTip] = useState<{ name: string; x: number; y: number } | null>(null);

  const show = (e: Event, name: string) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTip({ name, x: r.left + r.width / 2, y: r.bottom + 8 });
  };
  const hide = () => setTip(null);

  return (
    <div class="creators" role="group" aria-label="Creator">
      <button type="button" class="pill" aria-pressed={value === null} onClick={() => onChange(null)}>All</button>
      <div class="rail" onScroll={hide}>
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
      {tip && <div class="tip" role="tooltip" style={{ left: `${tip.x}px`, top: `${tip.y}px` }}>{tip.name}</div>}
    </div>
  );
}
