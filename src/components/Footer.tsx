export function Footer({ updated }: { updated: string }) {
  return (
    <footer class="wrap foot">
      <a href="https://artificialanalysis.ai/">Artificial Analysis</a>
      <span class="grow" />
      <span class="mono">{updated}</span>
    </footer>
  );
}
