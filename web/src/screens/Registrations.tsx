// Registrations: the registration form's answers (copied into the Registrations tab by the form's
// script). Each one can be added as a class student or a private client — the pop-up opens with the
// details filled in — or dismissed. The handled ones stay, out of the way, and a
// dismissed one can be put back.
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import type { CalcData, Rec } from "../calc";
import { today } from "../common";
import { clientPrefill, isClass, matchGroup, studentPrefill, waiting } from "../registrations";
import { useSave } from "../ui/save";
import { StudentDialog } from "./ClassesDialogs";
import { ClientDialog } from "./PrivateDialogs";

export function Registrations() {
  const { data, t, day } = useApp();
  const [adding, setAdding] = useState<Rec | null>(null);
  const [showHandled, setShowHandled] = useState(false);
  const saving = useSave();
  const all = data.readAll() as unknown as CalcData;
  const open = waiting(all);
  const handled = (all.Registrations ?? []).filter((r) => (r.status ?? "new") !== "new")
    .sort((a, b) => String(b.received).localeCompare(String(a.received)));
  const labels = { birth: t("reg_birth"), payment: t("reg_payment"), notes: t("reg_notes"), when: t("reg_when"), level: t("reg_level") };

  const mark = (registration: Rec, status: string, recordId: number | null = null) =>
    saving.run(() => data.update("Registrations", registration.id, { status, record_id: recordId }));

  function card(r: Rec, isOpen: boolean) {
    const forClass = isClass(r);
    const match = forClass ? matchGroup(all, r.school, r.grade) : {};
    return (
      <section class={"card registration" + (isOpen ? "" : " handled")}>
        <div class="registration-head">
          <strong>{r.child}</strong>
          <span class={"chip " + (forClass ? "" : "ok")}>{t(forClass ? "reg_kind_class" : "reg_kind_private")}</span>
          {!isOpen && <span class="chip">{t(r.status === "added" ? "reg_status_added" : "reg_status_dismissed")}</span>}
          <small class="muted">{t("reg_received")} {r.received ? day(String(r.received).slice(0, 10)) : ""}</small>
        </div>
        <dl class="details">
          <dt>{t("parent")}</dt><dd>{r.parent || "—"}</dd>
          <dt>{t("phone")}</dt><dd>{r.phone ? <a href={`tel:${r.phone}`}>{r.phone}</a> : "—"}</dd>
          <dt>{t("email")}</dt><dd>{r.email || "—"}</dd>
          {r.birth && <><dt>{t("reg_birth")}</dt><dd>{day(String(r.birth))}</dd></>}
          {forClass ? <>
            <dt>{t("school")}</dt><dd>{r.school} · {r.grade}</dd>
            <dt>{t("reg_payment")}</dt><dd>{r.payment || "—"}</dd>
          </> : <>
            {r.private_when && <><dt>{t("reg_when")}</dt><dd>{r.private_when}</dd></>}
            {r.payment && <><dt>{t("reg_payment")}</dt><dd>{r.payment}</dd></>}
            {r.private_level && <><dt>{t("reg_level")}</dt><dd>{r.private_level}</dd></>}
          </>}
          {r.notes && <><dt>{t("reg_notes")}</dt><dd>{r.notes}</dd></>}
        </dl>
        {isOpen && forClass && !match.group && <p class="hint">{t("reg_no_group")}</p>}
        {isOpen && (
          <div class="head-actions">
            <button class="btn primary" onClick={() => setAdding(r)}>{t(forClass ? "reg_add_student" : "reg_add_client")}</button>
            <button class="btn" onClick={() => mark(r, "dismissed")}>{t("reg_dismiss")}</button>
          </div>
        )}
        {r.status === "dismissed" && (
          <div class="head-actions"><button class="btn" onClick={() => mark(r, "new")}>{t("reg_restore")}</button></div>
        )}
      </section>
    );
  }

  return (
    <>
      <h1>{t("registrations")}</h1>
      <p class="muted">{t("registrations_hint")}</p>
      {saving.error && <p class="error">{t(saving.error)}</p>}
      {open.length ? open.map((r) => card(r, true))
        : <div class="empty"><p>{t("reg_none")}</p><p class="hint">{t("reg_setup")}</p></div>}
      {handled.length > 0 && (
        <p><button class="link" onClick={() => setShowHandled(!showHandled)}>{t(showHandled ? "reg_hide_handled" : "reg_show_handled")} ({handled.length})</button></p>
      )}
      {showHandled && handled.map((r) => card(r, false))}

      {adding && (isClass(adding)
        ? <StudentDialog prefill={studentPrefill(all, adding, today(), labels)} onClose={() => setAdding(null)}
            onSaved={(id) => mark(adding, "added", id)} />
        : <ClientDialog prefill={clientPrefill(adding, labels)} onClose={() => setAdding(null)}
            onSaved={(id) => mark(adding, "added", id)} />)}
    </>
  );
}
