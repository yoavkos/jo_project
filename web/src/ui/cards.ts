// On the phone, tables show as cards: each cell gets its column's name (data-label) so the CSS can
// write "Price  ₪1,000" on one line. Done for every table, also ones that appear later (a fold opened,
// a month changed), by watching the page.
export function labelTables(root: HTMLElement): () => void {
  const label = () => {
    root.querySelectorAll("table").forEach((table) => {
      const header = [...table.rows].find((row) => row.querySelector("th"));
      if (!header) return;
      const names = [...header.cells].map((cell) => cell.textContent?.trim() ?? "");
      for (const row of table.rows) {
        if (row === header) continue;
        [...row.cells].forEach((cell, i) => {
          if (cell.dataset.label !== names[i]) cell.dataset.label = names[i] ?? "";
        });
      }
    });
  };
  label();
  const watcher = new MutationObserver(label);
  watcher.observe(root, { childList: true, subtree: true });
  return () => watcher.disconnect();
}
