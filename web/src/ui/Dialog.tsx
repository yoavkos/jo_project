// A pop-up window over the page, like the Python app's #modal: Esc, ✕ or Cancel close it.
import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { useApp } from "../app/context";

export function Dialog({ title, onClose, small = false, children }:
  { title: string; onClose: () => void; small?: boolean; children: ComponentChildren }) {
  const { t } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.open && dialog.close();
  }, []);
  return (
    <dialog ref={ref} class={small ? "dialog small" : "dialog"} onClose={onClose}>
      <div class="dialog-head">
        <h2>{title}</h2>
        <button type="button" class="icon-button" aria-label={t("close")} onClick={onClose}>✕</button>
      </div>
      {children}
    </dialog>
  );
}
