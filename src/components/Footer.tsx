interface Props { updated: string; busy: boolean; onRefresh: () => void }

export function Footer({ updated, busy, onRefresh }: Props) {
  return (
    <footer class="wrap foot">
      <a href="https://artificialanalysis.ai/">Artificial Analysis</a>
      <span class="grow" />
      <span class="mono">{updated}</span>
      <button type="button" class="refresh" onClick={onRefresh} disabled={busy} aria-label="Refresh data" title="Refresh data">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class={busy ? "spin" : ""} aria-hidden="true">
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v5h-5" />
        </svg>
      </button>
    </footer>
  );
}
