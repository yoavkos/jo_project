// The private-lessons pop-ups, as dialog_private.html and dialog_client.html: a lesson (from a package,
// or paid on the spot) or a package, and the client window — also opened small from the lesson
// pop-up ("+ New client"), where the new client is then chosen.
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import * as calc from "../calc";
import { PRIVATE_METHODS, RECEIPTS, today } from "../common";
import * as forms from "../forms";
import type { Row } from "../storage/schema";
import { Dialog } from "../ui/Dialog";
import { DateField } from "../ui/fields";
import { useSave } from "../ui/save";

const str = (value: unknown) => (value == null ? "" : String(value));

/** The chosen client; it must exist in the database. */
function clientField(fields: forms.Fields, clients: Row[]): number {
  return Number(forms.choice(fields, "client_id", clients.map((c) => String(c.id)), "error_client"));
}

/** Price, method and receipt, shared by packages and lessons paid on the spot. TWINT is typed in francs and kept in shekels. */
function paymentFields(fields: forms.Fields) {
  const method = forms.choice(fields, "method", PRIVATE_METHODS);
  return { price: method === "twint" ? calc.pyRound(forms.amount(fields, "price_chf") * calc.CHF_RATE, 2) : forms.amount(fields, "price", true), method,
           receipt: forms.choice(fields, "receipt", RECEIPTS), receipt_no: forms.text(fields, "receipt_no") };
}

function PaymentInputs({ row, price, setPrice }: { row: calc.Rec | null; price: string; setPrice: (p: string) => void }) {
  const { t, money } = useApp();
  const [method, setMethod] = useState(str(row?.method));
  const [francs, setFrancs] = useState(row?.method === "twint" ? String(row.price / calc.CHF_RATE) : "");
  return (
    <div class="form-grid">
      {method === "twint" ? (
        <label>{t("price_per_lesson")} (CHF)
          <input type="number" name="price_chf" min="0.01" step="0.01" required value={francs} onInput={(e) => setFrancs(e.currentTarget.value)} />
          <small>≈ {money(calc.pyRound(Number(francs) * calc.CHF_RATE, 2))} · {t("twint_hint")}</small>
        </label>
      ) : (
        <label>{t("price_per_lesson")} (₪)
          <input type="number" name="price" min="1" step="1" required value={price} onInput={(e) => setPrice(e.currentTarget.value)} />
        </label>
      )}
      <label>{t("method")}
        <select name="method" required onChange={(e) => setMethod(e.currentTarget.value)}>
          <option value=""></option>
          {PRIVATE_METHODS.map((m) => <option value={m} selected={method === m}>{t("method_" + m)}</option>)}
        </select>
      </label>
      <label>{t("receipt")}
        <select name="receipt">
          {RECEIPTS.map((r) => <option value={r} selected={(row?.receipt ?? "pending") === r}>{t("receipt_" + r)}</option>)}
        </select>
      </label>
      <label>{t("receipt_no")} <input type="text" name="receipt_no" defaultValue={str(row?.receipt_no)} /></label>
    </div>
  );
}

function ClientPicker({ clients, value, onChange, onNew }:
  { clients: Row[]; value: string; onChange: (id: string) => void; onNew: () => void }) {
  const { t } = useApp();
  return (
    <div class="picker-row">
      <label class="grow">{t("client")}
        <select name="client_id" required value={value} onChange={(e) => onChange(e.currentTarget.value)}>
          <option value="">{t("choose_client")}</option>
          {clients.map((c) => <option value={String(c.id)}>{c.name}</option>)}
        </select>
      </label>
      <a href="#" class="link-button" onClick={(e) => { e.preventDefault(); onNew(); }}>+ {t("new_client")}</a>
    </div>
  );
}

export type PrivateOpen = { tab: "lesson" | "package"; lesson?: calc.Rec; pack?: calc.Rec; clientId?: number };

/** Add or edit a lesson or a package. */
export function PrivateDialog({ open, onClose }: { open: PrivateOpen; onClose: () => void }) {
  const { data, t } = useApp();
  const all = data.readAll();
  const editing = open.lesson ?? open.pack ?? null;
  const [tab, setTab] = useState(open.pack ? "package" : open.tab);
  const keep = editing?.client_id;
  const clients = [...all.Clients].filter((c) => c.active || c.id === keep)
    .sort((a, b) => String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()));
  const clientById = (id: string) => all.Clients.find((c) => String(c.id) === id);

  const lesson = open.lesson;
  const pack = open.pack;
  const startClient = str(lesson?.client_id ?? pack?.client_id ?? open.clientId);
  const usualPrice = (id: string) => str(clientById(id)?.price);
  const [lessonClient, setLessonClient] = useState(startClient);
  const [packClient, setPackClient] = useState(startClient);
  const [kind, setKind] = useState(str(lesson?.kind) || "package");
  const [count, setCount] = useState(str(lesson?.count) || "1");
  const [lessonPrice, setLessonPrice] = useState(str(lesson?.price) || usualPrice(startClient));
  const [packPrice, setPackPrice] = useState(str(pack?.price) || usualPrice(startClient));
  const [newClientFor, setNewClientFor] = useState<"lesson" | "package" | null>(null);
  const saving = useSave(onClose);

  function chooseLessonClient(id: string) {
    setLessonClient(id);
    if (usualPrice(id)) setLessonPrice(usualPrice(id));
  }
  function choosePackClient(id: string) {
    setPackClient(id);
    if (usualPrice(id)) setPackPrice(usualPrice(id));
  }

  // "from a package": the client's lessons left, in orange with a link when there aren't enough
  const left = lessonClient ? calc.lessonsLeft(all, Number(lessonClient)) : 0;
  const short = left < Number(count || 1);

  function saveLesson(event: Event) {
    event.preventDefault();
    saving.run(async () => {
      const f = forms.fieldsOf(event.currentTarget as HTMLFormElement);
      const chosenKind = forms.choice(f, "kind", ["package", "spot"]);
      const row: Row = { client_id: clientField(f, all.Clients), date: forms.date(f), count: forms.count(f, "count"),
                         kind: chosenKind, note: forms.text(f, "note"), price: null, method: null, receipt: null, receipt_no: null };
      if (chosenKind === "spot") Object.assign(row, paymentFields(f));
      if (lesson) await data.update("Lessons", lesson.id as number, row);
      else await data.add("Lessons", row);
    });
  }

  function savePackage(event: Event) {
    event.preventDefault();
    saving.run(async () => {
      const f = forms.fieldsOf(event.currentTarget as HTMLFormElement);
      const row: Row = { client_id: clientField(f, all.Clients), date: forms.date(f), lessons: forms.count(f, "lessons"),
                         note: forms.text(f, "note"), ...paymentFields(f) };
      if (pack) await data.update("Packages", pack.id as number, row);
      else await data.add("Packages", row);
    });
  }

  const actions = (
    <>
      {saving.error && <p class="form-error">{t(saving.error)}</p>}
      <div class="dialog-actions">
        <button type="button" class="btn" onClick={onClose}>{t("cancel")}</button>
        <button class="btn primary">{t("save")}</button>
      </div>
    </>
  );

  return (
    <Dialog title={t(editing ? "edit" : "add_private_lesson")} onClose={onClose}>
      {!editing && (
        <div class="segmented">
          <button type="button" class={tab === "lesson" ? "current" : ""} onClick={() => setTab("lesson")}>{t("lesson")}</button>
          <button type="button" class={tab === "package" ? "current" : ""} onClick={() => setTab("package")}>{t("package")}</button>
        </div>
      )}

      {tab === "lesson" ? (
        <form onSubmit={saveLesson}>
          <ClientPicker clients={clients} value={lessonClient} onChange={chooseLessonClient} onNew={() => setNewClientFor("lesson")} />
          <div class="form-grid">
            <label>{t("date")} <DateField value={str(lesson?.date) || today()} required /></label>
            <label>{t("lesson_count")} <input type="number" name="count" min="1" step="1" required value={count} onInput={(e) => setCount(e.currentTarget.value)} /></label>
          </div>
          <fieldset class="choice">
            <legend>{t("how_paid")}</legend>
            {(["package", "spot"] as const).map((k) => (
              <label class="radio-card"><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
                <span><strong>{t("kind_" + k)}</strong><small>{t(`kind_${k}_hint`)}</small></span></label>
            ))}
          </fieldset>
          {lessonClient && kind === "package" && (
            <p class={short ? "left-box short" : "left-box"}>
              {t("lessons_left_in_packages")}: <strong>{left}</strong>.
              {!editing && short && <> <button type="button" class="link-button" onClick={() => { choosePackClient(lessonClient); setTab("package"); }}>{t("add_a_package")}</button></>}
            </p>
          )}
          {kind === "spot" && <fieldset class="spot-fields"><PaymentInputs row={lesson ?? null} price={lessonPrice} setPrice={setLessonPrice} /></fieldset>}
          <label>{t("note")} <input type="text" name="note" defaultValue={str(lesson?.note)} /></label>
          {actions}
        </form>
      ) : (
        <form onSubmit={savePackage}>
          <ClientPicker clients={clients} value={packClient} onChange={choosePackClient} onNew={() => setNewClientFor("package")} />
          <div class="form-grid">
            <label>{t("payment_date")} <DateField value={str(pack?.date) || today()} required /></label>
            <label>{t("lesson_count")} <input type="number" name="lessons" min="1" step="1" required defaultValue={str(pack?.lessons)} /></label>
          </div>
          <PaymentInputs row={pack ?? null} price={packPrice} setPrice={setPackPrice} />
          <label>{t("note")} <input type="text" name="note" defaultValue={str(pack?.note)} /></label>
          {actions}
        </form>
      )}

      {newClientFor && (
        <ClientDialog small onClose={() => setNewClientFor(null)}
          onSaved={(id) => (newClientFor === "lesson" ? chooseLessonClient : choosePackClient)(String(id))} />
      )}
    </Dialog>
  );
}

/** Add or edit a client. small: the window opened from the lesson pop-up; onSaved gets the client's id. */
export function ClientDialog({ client, prefill, small = false, onClose, onSaved }:
  { client?: calc.Rec; prefill?: calc.Rec; small?: boolean; onClose: () => void; onSaved?: (id: number) => void }) {
  const { data, t } = useApp();
  const saving = useSave(onClose);
  const start = client ?? prefill; // the details the fields start with (a registration for a new client)
  const all = data.readAll();
  const inUse = client && [...all.Packages, ...all.Lessons].some((row) => row.client_id === client.id);

  function save(event: Event) {
    event.preventDefault();
    saving.run(async () => {
      const f = forms.fieldsOf(event.currentTarget as HTMLFormElement);
      const row: Row = {
        name: forms.text(f, "name", true), parent: forms.text(f, "parent"), phone: forms.text(f, "phone"),
        email: forms.email(f, "email"), address: forms.text(f, "address"),
        price: (f.price ?? "").trim() ? forms.amount(f, "price", true) : null,
        note: forms.text(f, "note"), active: client ? f.active === "on" : true,
      };
      let id = client?.id as number | undefined;
      if (id) await data.update("Clients", id, row);
      else id = await data.add("Clients", row);
      onSaved?.(id);
    });
  }

  function remove() {
    if (!client || !confirm(t("confirm_delete"))) return;
    saving.run(async () => {
      await data.delete("Clients", client.id as number);
      location.hash = "#/clients";
    });
  }

  return (
    <Dialog title={t(client ? "edit_client" : "new_client")} small={small} onClose={onClose}>
      <form onSubmit={save}>
        <label>{t("name")} <input type="text" name="name" defaultValue={str(start?.name)} required autofocus /></label>
        <div class="form-grid">
          <label>{t("parent")} <input type="text" name="parent" defaultValue={str(start?.parent)} /></label>
          <label>{t("phone")} <input type="tel" name="phone" defaultValue={str(start?.phone)} /></label>
          <label>{t("email")} <input type="email" name="email" defaultValue={str(start?.email)} /></label>
          <label>{t("usual_price")} (₪) <input type="number" name="price" min="1" step="1" defaultValue={str(start?.price)} /></label>
        </div>
        <label>{t("address")} <input type="text" name="address" defaultValue={str(start?.address)} /></label>
        <label>{t("note")} <input type="text" name="note" defaultValue={str(start?.note)} /></label>
        {client && <label class="checkbox"><input type="checkbox" name="active" defaultChecked={Boolean(client.active)} /> {t("active")}</label>}
        {saving.error && <p class="form-error">{t(saving.error)}</p>}
        <div class="dialog-actions">
          <button type="button" class="btn" onClick={onClose}>{t("cancel")}</button>
          <button class="btn primary">{t("save")}</button>
        </div>
      </form>
      {client && (inUse
        ? <p class="hint">{t("client_in_use_hint")}</p>
        : <button class="link" onClick={remove}>{t("delete_client")}</button>)}
    </Dialog>
  );
}
