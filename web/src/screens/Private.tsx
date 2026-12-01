// Private lessons: the lessons of a month, the packages, the client database and one client's page —
// as private.py and its templates — plus the payments waiting for a receipt (/receipts in app.py).
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import * as calc from "../calc";
import { describePayments, thisMonth } from "../common";
import * as forms from "../forms";
import { Icon } from "../ui/Icon";
import { useSave } from "../ui/save";
import { ClientDialog, PrivateDialog, type PrivateOpen } from "./PrivateDialogs";

/** Every tab's rows, loosely typed for display (each row's columns are in SCHEMA). */
const records = (data: { readAll: () => unknown }) => data.readAll() as Record<string, calc.Rec[]>;

const byDateThenId = (a: calc.Rec, b: calc.Rec) => (a.date === b.date ? Number(a.id) - Number(b.id) : String(a.date).localeCompare(String(b.date)));

/** Title; under it Lessons | Packages with the page's button, and the client database on the right. */
function Head({ tab, button, onButton }: { tab: "lessons" | "packages" | "clients"; button: string; onButton: () => void }) {
  const { t } = useApp();
  return (
    <>
      <div class="page-head"><h1>{t("lessons")}</h1></div>
      <div class="tabs-row">
        <div class="tabs-group">
          <nav class="tabs">
            <a href="#/lessons" class={tab === "lessons" ? "current" : ""}>{t("lessons_tab")}</a>
            <a href="#/lessons/packages" class={tab === "packages" ? "current" : ""}>{t("packages")}</a>
          </nav>
          <a href="#" class="btn primary" onClick={(e) => { e.preventDefault(); onButton(); }}><Icon name="plus" size={16} />{button}</a>
        </div>
        <a href="#/clients" class={"btn " + (tab === "clients" ? "selected" : "")}><Icon name="lesson" size={16} />{t("client_database")}</a>
      </div>
    </>
  );
}

function useDelete() {
  const { data, t } = useApp();
  const saving = useSave();
  return (sheet: "Lessons" | "Packages", id: unknown) => {
    if (confirm(t("confirm_delete"))) saving.run(() => data.delete(sheet, id as number));
  };
}

/** Lessons of one month, newest first. */
export function Lessons({ query }: { query: URLSearchParams }) {
  const { data, t, money, month: monthName, day } = useApp();
  const [open, setOpen] = useState<PrivateOpen | null>(null);
  const remove = useDelete();
  const asked = query.get("month") ?? "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : thisMonth();
  const all = records(data);
  const allocations = calc.allocateLessons(all);
  const worth = new Map<unknown, number>(); // a lesson can span two packages
  for (const row of allocations) worth.set(row.lesson_id, (worth.get(row.lesson_id) ?? 0) + row.count * row.price);
  const unpaid = new Set(allocations.filter((row) => row.package_id === null && !row.spot).map((row) => row.lesson_id));
  const rows = [...all.Lessons].sort(byDateThenId).reverse().filter((l) => String(l.date).slice(0, 7) === month)
    .map((l): calc.Rec => ({ ...l, client: all.Clients.find((c) => c.id === l.client_id)!, worth: calc.pyRound(worth.get(l.id) ?? 0, 2), unpaid: unpaid.has(l.id as number) }));
  const total = calc.pyRound(rows.reduce((sum, r) => sum + r.worth, 0), 2);
  const count = rows.reduce((sum, r) => sum + Number(r.count), 0);

  return (
    <>
      <Head tab="lessons" button={t("new_lesson")} onButton={() => setOpen({ tab: "lesson" })} />
      <div class="toolbar">
        <div class="month-nav">
          <a href={`#/lessons?month=${calc.addMonths(month, -1)}`} class="icon-button" aria-label="←">‹</a>
          <strong>{monthName(month)}</strong>
          <a href={`#/lessons?month=${calc.addMonths(month, 1)}`} class="icon-button" aria-label="→">›</a>
        </div>
        <p class="muted">{count} {t("lessons_short")} · {money(total)}</p>
      </div>
      {rows.length ? (
        <table><tbody>
          <tr><th>{t("date")}</th><th>{t("client")}</th><th class="number">{t("lesson_count")}</th>
            <th>{t("how_paid")}</th><th class="number">{t("worth")}</th><th></th></tr>
          {rows.map((l) => (
            <tr>
              <td>{day(String(l.date))}</td>
              <td><a href={`#/clients/${l.client.id}`}>{l.client.name}</a></td>
              <td class="number">{l.count}</td>
              <td>{l.kind === "spot" ? <span class="chip">{t("kind_spot")} · {t("method_" + l.method)}</span>
                : l.unpaid ? <span class="chip warn">{t("without_package")}</span>
                : <span class="chip">{t("kind_package")}</span>}</td>
              <td class="number">{money(l.worth)}</td>
              <td class="row-actions">
                <a href="#" onClick={(e) => { e.preventDefault(); setOpen({ tab: "lesson", lesson: l }); }}>{t("edit")}</a>
                <button class="link" onClick={() => remove("Lessons", l.id)}>{t("delete")}</button>
              </td>
            </tr>
          ))}
        </tbody></table>
      ) : (
        <div class="empty"><p>{t("no_lessons_month")}</p>
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setOpen({ tab: "lesson" }); }}>{t("new_lesson")}</a></div>
      )}
      {open && <PrivateDialog open={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Every package, newest first, with lessons used and left. */
export function Packages() {
  const { data, t, money, day } = useApp();
  const [open, setOpen] = useState<PrivateOpen | null>(null);
  const remove = useDelete();
  const all = records(data);
  const used = calc.usedPerPackage(all);
  const rows = [...all.Packages].sort(byDateThenId).reverse().map((p): calc.Rec => ({
    ...p, client: all.Clients.find((c) => c.id === p.client_id)!, used: used.get(p.id as number) ?? 0,
    left: Number(p.lessons) - (used.get(p.id as number) ?? 0) }));
  return (
    <>
      <Head tab="packages" button={t("new_package")} onButton={() => setOpen({ tab: "package" })} />
      {rows.length ? (
        <table><tbody>
          <tr><th>{t("date")}</th><th>{t("client")}</th><th class="number">{t("lesson_count")}</th>
            <th class="number">{t("used")}</th><th class="number">{t("left")}</th><th class="number">{t("total")}</th>
            <th>{t("method")}</th><th>{t("receipt")}</th><th></th></tr>
          {rows.map((p) => (
            <tr>
              <td>{day(String(p.date))}</td>
              <td><a href={`#/clients/${p.client.id}`}>{p.client.name}</a></td>
              <td class="number">{p.lessons} × {money(Number(p.price))}</td>
              <td class="number">{p.used}</td>
              <td class="number"><strong>{p.left}</strong></td>
              <td class="number">{money(Number(p.lessons) * Number(p.price))}</td>
              <td>{t("method_" + p.method)}</td>
              <td><span class={"chip " + (p.receipt === "pending" ? "warn" : "")}>{t("receipt_" + p.receipt)}{p.receipt_no ? ` #${p.receipt_no}` : ""}</span></td>
              <td class="row-actions">
                <a href="#" onClick={(e) => { e.preventDefault(); setOpen({ tab: "package", pack: p }); }}>{t("edit")}</a>
                <button class="link" onClick={() => remove("Packages", p.id)}>{t("delete")}</button>
              </td>
            </tr>
          ))}
        </tbody></table>
      ) : (
        <div class="empty"><p>{t("no_packages")}</p>
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setOpen({ tab: "package" }); }}>{t("new_package")}</a></div>
      )}
      {open && <PrivateDialog open={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The client database: active clients first, by name. */
export function Clients() {
  const { data, t, money } = useApp();
  const [adding, setAdding] = useState(false);
  const all = records(data);
  const rows = [...all.Clients]
    .sort((a, b) => Number(!a.active) - Number(!b.active) || String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()))
    .map((c): calc.Rec => ({ ...c, left: calc.lessonsLeft(all, c.id as number) }));
  return (
    <>
      <Head tab="clients" button={t("new_client")} onButton={() => setAdding(true)} />
      {rows.length ? (
        <table class="clickable"><tbody>
          <tr><th>{t("name")}</th><th>{t("parent")}</th><th>{t("phone")}</th><th>{t("email")}</th>
            <th>{t("address")}</th><th class="number">{t("usual_price")}</th><th class="number">{t("lessons_left")}</th></tr>
          {rows.map((c) => (
            <tr class={c.active ? "" : "inactive"} onClick={() => (location.hash = `#/clients/${c.id}`)}>
              <td><a href={`#/clients/${c.id}`}>{c.name}</a>{!c.active && <> <span class="chip">{t("inactive")}</span></>}</td>
              <td>{c.parent ?? ""}</td>
              <td>{c.phone ?? ""}</td>
              <td>{c.email ?? ""}</td>
              <td>{c.address ?? ""}</td>
              <td class="number">{c.price ? money(Number(c.price)) : ""}</td>
              <td class="number">{c.left}</td>
            </tr>
          ))}
        </tbody></table>
      ) : (
        <div class="empty"><p>{t("no_clients")}</p>
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setAdding(true); }}>{t("new_client")}</a></div>
      )}
      {adding && <ClientDialog onClose={() => setAdding(false)} />}
    </>
  );
}

/** One client: details, packages and lessons. */
export function Client({ id }: { id: number }) {
  const { data, t, money, day } = useApp();
  const [open, setOpen] = useState<PrivateOpen | null>(null);
  const [editing, setEditing] = useState(false);
  const all = records(data);
  const client = all.Clients.find((c) => c.id === id);
  if (!client) return <p>{t("not_found")}</p>;
  const used = calc.usedPerPackage(all);
  const packages = all.Packages.filter((p) => p.client_id === id)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map((p): calc.Rec => ({ ...p, used: used.get(p.id as number) ?? 0, left: Number(p.lessons) - (used.get(p.id as number) ?? 0) }));
  const lessons = all.Lessons.filter((l) => l.client_id === id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const left = calc.lessonsLeft(all, id);

  return (
    <>
      <p><a href="#/clients" class="back">← {t("clients")}</a></p>
      <div class="page-head split">
        <h1>{client.name}{!client.active && <> <span class="chip">{t("inactive")}</span></>}</h1>
        <div class="head-actions">
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setEditing(true); }}>{t("edit_client")}</a>
          <a href="#" class="btn primary" onClick={(e) => { e.preventDefault(); setOpen({ tab: "lesson", clientId: id }); }}>
            <Icon name="plus" size={16} />{t("new_lesson")}</a>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <h2 class="card-title">{t("details")}</h2>
          <dl class="details">
            {["parent", "phone", "email", "address"].map((key) => <><dt>{t(key)}</dt><dd>{client[key] || "—"}</dd></>)}
            <dt>{t("usual_price")}</dt><dd>{client.price ? money(Number(client.price)) : "—"}</dd>
            {client.note && <><dt>{t("note")}</dt><dd>{client.note}</dd></>}
          </dl>
        </section>
        <section class="card center">
          <span class="label">{t("lessons_left")}</span>
          <p class={"big-number " + (left <= 0 ? "warn-text" : "")}>{left}</p>
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setOpen({ tab: "package", clientId: id }); }}>{t("new_package")}</a>
        </section>
      </div>

      <h2>{t("packages")}</h2>
      {packages.length ? (
        <table><tbody>
          <tr><th>{t("date")}</th><th class="number">{t("lesson_count")}</th><th class="number">{t("used")}</th>
            <th class="number">{t("left")}</th><th class="number">{t("total")}</th><th>{t("method")}</th><th></th></tr>
          {packages.map((p) => (
            <tr>
              <td>{day(String(p.date))}</td>
              <td class="number">{p.lessons} × {money(Number(p.price))}</td>
              <td class="number">{p.used}</td>
              <td class="number"><strong>{p.left}</strong></td>
              <td class="number">{money(Number(p.lessons) * Number(p.price))}</td>
              <td>{t("method_" + p.method)}</td>
              <td class="row-actions"><a href="#" onClick={(e) => { e.preventDefault(); setOpen({ tab: "package", pack: p }); }}>{t("edit")}</a></td>
            </tr>
          ))}
        </tbody></table>
      ) : <p class="muted">{t("no_packages")}</p>}

      <h2>{t("lessons_tab")}</h2>
      {lessons.length ? (
        <table><tbody>
          <tr><th>{t("date")}</th><th class="number">{t("lesson_count")}</th><th>{t("how_paid")}</th><th>{t("note")}</th><th></th></tr>
          {lessons.map((l) => (
            <tr>
              <td>{day(String(l.date))}</td>
              <td class="number">{l.count}</td>
              <td><span class="chip">{l.kind === "spot" ? `${t("kind_spot")} · ${money(Number(l.price) * Number(l.count))}` : t("kind_package")}</span></td>
              <td>{l.note ?? ""}</td>
              <td class="row-actions"><a href="#" onClick={(e) => { e.preventDefault(); setOpen({ tab: "lesson", lesson: l }); }}>{t("edit")}</a></td>
            </tr>
          ))}
        </tbody></table>
      ) : <p class="muted">{t("no_lessons_yet")}</p>}

      {open && <PrivateDialog open={open} onClose={() => setOpen(null)} />}
      {editing && <ClientDialog client={client} onClose={() => setEditing(false)} />}
    </>
  );
}

/** Business payments still waiting for a receipt, oldest first; each can be marked as issued. */
export function Receipts() {
  const { data, t, money, day } = useApp();
  const saving = useSave();
  const all = records(data);
  const pending = calc.businessPayments(all).filter((p) => p.receipt === "pending").sort((a, b) => a.date.localeCompare(b.date));
  const payments = describePayments(all, pending);

  function issued(event: Event, sheet: "Packages" | "Lessons" | "Enrollments", id: number) {
    event.preventDefault();
    const f = forms.fieldsOf(event.currentTarget as HTMLFormElement);
    saving.run(() => data.update(sheet, id, { receipt: "issued", receipt_no: forms.text(f, "receipt_no") }));
  }

  return (
    <>
      <p><a href="#/">← {t("dashboard")}</a></p>
      <h1>{t("payments_waiting_receipt_title")}</h1>
      {saving.error && <p class="error">{t(saving.error)}</p>}
      {payments.length ? (
        <table><tbody>
          <tr><th>{t("date")}</th><th>{t("payer")}</th><th>{t("source")}</th><th class="number">{t("amount")}</th>
            <th>{t("method")}</th><th></th></tr>
          {payments.map((p) => (
            <tr key={`${p.sheet}-${p.id}`}>
              <td>{day(p.date)}</td>
              <td><a href={p.link}>{p.payer}</a></td>
              <td>{t(p.source === "private" ? "lessons" : "classes")}</td>
              <td class="number">{money(p.amount)}</td>
              <td>{t("method_" + p.method)}</td>
              <td>
                <form class="inline-form" onSubmit={(e) => issued(e, p.sheet, p.id)}>
                  <input class="small" type="text" name="receipt_no" placeholder={t("receipt_no")} />
                  <button>{t("mark_issued")}</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody></table>
      ) : <p>{t("no_receipts_waiting")}</p>}
    </>
  );
}
