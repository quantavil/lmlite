interface Props { indexVersion: string; updated: string; left: number | null; busy: boolean; onRefresh: () => void }

export function Footer({ indexVersion, updated, left, busy, onRefresh }: Props) {
  return (
    <footer class="wrap foot">
      <a href="https://artificialanalysis.ai/">Artificial Analysis</a>
      {indexVersion && <span class="mono">Index v{indexVersion}</span>}
      <span class="grow" />
      {updated && <span class="mono">{updated}</span>}
      {left !== null && <span class="mono" title={`${left} refreshes left today`}>{left} left</span>}
      <button type="button" class="refresh" aria-disabled={busy || left === 0} onClick={() => !busy && left !== 0 && onRefresh()}
        aria-label={left === null ? "Refresh data" : `Refresh data, ${left} left`} title={left === null ? "Refresh data" : `${left} refreshes left`}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class={busy ? "spin" : ""} aria-hidden="true">
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v5h-5" />
        </svg>
      </button>
    </footer>
  );
}
