// Class management, as classes_manage.html: pick a semester → its schools → their groups → each
// student with "paid?". A student's pop-up sets the start date (the price follows, pro rata by
// days) and the payment; the semester's dates can be changed; "+ School year" adds S1 and S2.
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import * as calc from "../calc";
import type { Rec } from "../calc";
import * as classes from "../classes";
import { METHODS, RECEIPTS, today } from "../common";
import * as forms from "../forms";
import { Dialog } from "../ui/Dialog";
import { DateField } from "../ui/fields";
import { Icon } from "../ui/Icon";
import { useSave } from "../ui/save";
import { ClassesHead } from "./ClassesData";
import { StudentDialog } from "./ClassesDialogs";

const str = (value: unknown) => (value == null ? "" : String(value));

/** Which schools and groups are open — kept while the app is open, so they stay open after saving. */
function openFolds(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem("folds") ?? "[]");
  } catch {
    return [];
  }
}
function Fold({ id, summary, children, className }: { id: string; summary: preact.ComponentChildren; children: preact.ComponentChildren; className: string }) {
  return (
    <details class={`fold ${className}`} open={openFolds().includes(id)} onToggle={(e) => {
      const open = openFolds().filter((x) => x !== id);
      if ((e.currentTarget as HTMLDetailsElement).open) open.push(id);
      try {
        sessionStorage.setItem("folds", JSON.stringify(open));
      } catch {
        // not kept: fine
      }
    }}>
      <summary>{summary}</summary>
      {children}
    </details>
  );
}

export function ClassesManage({ query }: { query: URLSearchParams }) {
  const { data, t, money, day } = useApp();
  const [editing, setEditing] = useState<{ row: Rec; pay: boolean } | null>(null);
  const [semesterDates, setSemesterDates] = useState(false);
  const [newStudent, setNewStudent] = useState(false);
  const saving = useSave();
  const all = data.readAll() as unknown as Record<string, Rec[]>;
  const now = today();
  const semesters = [...all.Semesters].sort((a, b) => String(a.start).localeCompare(String(b.start)));
  const asked = Number(query.get("semester"));
  const shown = (asked && semesters.find((s) => s.id === asked)) || classes.currentSemester(semesters, now);
  const nextYear = Math.max(calc.schoolYear(now) - 1, ...semesters.map((s) => Number(s.year))) + 1;
  const name = (s: Rec) => calc.semesterName(s as { year: number; term: string });

  function addYear() {
    saving.run(async () => {
      const first = await data.batch((b) => classes.addYear(b, nextYear));
      location.hash = `#/classes?semester=${first}`;
    });
  }
  const yearButton = (primary: boolean) => (
    <button class={primary ? "btn primary" : "btn"} onClick={addYear}>
      <Icon name="plus" size={16} />{t("school_year")} {nextYear}–{(nextYear + 1) % 100}
    </button>
  );

  if (!shown) {
    return (
      <>
        <ClassesHead tab="manage" />
        {saving.error && <p class="error">{t(saving.error)}</p>}
        <div class="empty"><p>{t("no_semesters")}</p>{yearButton(true)}</div>
      </>
    );
  }

  const rows = all.Enrollments.filter((e) => e.semester_id === shown.id).map((e) => classes.enrollmentRow(all, e));
  const schools = classes.sortedSchools(all.Schools).flatMap((school) => {
    const groups = classes.sortedGroups(all.Groups, school.id).flatMap((group) => {
      const students = rows.filter((r) => r.group_id === group.id)
        .sort((a, b) => String(a.student.name).toLowerCase().localeCompare(String(b.student.name).toLowerCase()));
      return students.length ? [{ ...group, label: classes.groupLabel(group), students, ...classes.totalsOf(students) } as Rec] : [];
    });
    return groups.length ? [{ ...school, groups, ...classes.totalsOf(groups.flatMap((g) => g.students)) } as Rec] : [];
  });
  const totals = classes.totalsOf(rows);

  return (
    <>
      <ClassesHead tab="manage" />
      {saving.error && <p class="error">{t(saving.error)}</p>}
      <div class="toolbar">
        <nav class="tabs semester-tabs">
          {semesters.map((s) => <a href={`#/classes?semester=${s.id}`} class={s.id === shown.id ? "current" : ""}>{name(s)}</a>)}
        </nav>
        {yearButton(false)}
      </div>

      <section class="card semester-card">
        <div class="semester-top">
          <div>
            <h2 class="card-title">{name(shown)}</h2>
            <p class="muted">{day(shown.start)} – {day(shown.end)}</p>
          </div>
          <a href="#" class="link-button" onClick={(e) => { e.preventDefault(); setSemesterDates(true); }}>{t("edit_dates")}</a>
        </div>
        <div class="stats four">
          <div class="stat"><small>{t("students")}</small><strong>{totals.count}</strong></div>
          <div class="stat"><small>{t("expected")}</small><strong>{money(totals.expected)}</strong></div>
          <div class="stat"><small>{t("paid")}</small><strong>{money(totals.paid)}</strong></div>
          <div class={"stat " + (totals.owed ? "warn" : "")}><small>{t("owed")}</small><strong>{money(totals.owed)}</strong></div>
        </div>
      </section>

      {schools.length ? schools.map((school) => (
        <Fold id={`school-${school.id}`} className="school-fold" key={`school-${school.id}`} summary={<>
          <span class="fold-title">{school.name}</span>
          <span class="muted">{school.groups.length} {t("groups_short")} · {school.count} {t("students_short")}</span>
          <span class="fold-end">{school.owed ? <span class="chip warn">{t("owed")} {money(school.owed)}</span>
            : <span class="chip ok">{t("all_paid")}</span>}</span>
        </>}>
          {school.groups.map((g: Rec) => (
            <Fold id={`group-${shown.id}-${g.id}`} className="group-fold" key={`group-${shown.id}-${g.id}`} summary={<>
              <span class="fold-title">{g.label}</span>
              <span class="muted">{t("day_" + g.day)} · {g.start_time}–{g.end_time}</span>
              <span class="fold-end"><span class="muted">{g.paid_count}/{g.count} {t("paid_short")}</span>
                {g.owed ? <span class="chip warn">{money(g.owed)}</span> : null}</span>
            </>}>
              <table><tbody>
                <tr><th>{t("student")}</th><th>{t("parent")}</th><th>{t("phone")}</th>
                  <th class="number">{t("price")}</th><th>{t("paid")}</th><th>{t("payment")}</th><th></th></tr>
                {g.students.map((r: Rec) => (
                  <tr>
                    <td>{r.student.name}{r.start && <><br /><small class="muted">{t("from_date")} {day(r.start)}</small></>}</td>
                    <td>{r.student.parent ?? ""}</td>
                    <td>{r.student.phone ?? ""}</td>
                    <td class="number">{money(Number(r.price))}</td>
                    <td>{r.paid ? <span class="badge paid">✓ {t("yes")}</span> : <span class="badge unpaid">{t("no")}</span>}</td>
                    <td>{r.paid && <small>{day(r.pay_date)} · {t("method_" + r.method)} · {t("receipt_" + r.receipt)}{r.receipt_no ? ` ${r.receipt_no}` : ""}</small>}</td>
                    <td class="row-actions">
                      {!r.paid && <a href="#" onClick={(e) => { e.preventDefault(); setEditing({ row: r, pay: true }); }}>{t("mark_paid")}</a>}
                      {!r.paid && Number(r.price) !== classes.TRIAL_PRICE && <button class="link" onClick={() => {
                        if (confirm(t("confirm_trial"))) saving.run(() => data.batch((b) => classes.trialOnly(b, r.id)));
                      }}>{t("trial_only")}</button>}
                      <a href="#" onClick={(e) => { e.preventDefault(); setEditing({ row: r, pay: false }); }}>{t("edit")}</a>
                    </td>
                  </tr>
                ))}
              </tbody></table>
            </Fold>
          ))}
        </Fold>
      )) : (
        <div class="empty"><p>{t("no_students_in_semester")}</p>
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setNewStudent(true); }}>{t("new_student")}</a></div>
      )}

      {editing && <EnrollmentDialog row={editing.row} pay={editing.pay} onClose={() => setEditing(null)} />}
      {semesterDates && <SemesterDialog semester={shown} onClose={() => setSemesterDates(false)} />}
      {newStudent && <StudentDialog onClose={() => setNewStudent(false)} />}
    </>
  );
}

/** One student in one semester: start date, price (pro rata by days), and the payment. pay: "Mark paid". */
function EnrollmentDialog({ row, pay, onClose }: { row: Rec; pay: boolean; onClose: () => void }) {
  const { data, t, money } = useApp();
  const saving = useSave(onClose);
  const semester = row.semester;
  const full = Number(row.group.price);
  const [price, setPrice] = useState(str(row.price));
  const [paid, setPaid] = useState(Boolean(row.paid) || pay);

  /** A new start date sets the price to the group's price for the days left. */
  function chooseStart(start: string) {
    if (start) setPrice(String(calc.proportionalPrice(full, semester, start)));
  }

  function save(event: Event) {
    event.preventDefault();
    const f = forms.fieldsOf(event.currentTarget as HTMLFormElement);
    saving.run(() => data.batch((b) => classes.saveEnrollment(b, f, row.id)));
  }
  function remove() {
    if (confirm(t("confirm_delete"))) saving.run(() => data.delete("Enrollments", row.id));
  }

  return (
    <Dialog title={String(row.student.name)} onClose={onClose}>
      <p class="muted">{semester.name} · {row.group.label} · {row.group.school}</p>
      <form onSubmit={save}>
        <div class="form-grid">
          <label>{t("start_date")} <DateField name="start" value={row.start || semester.start} required
            min={semester.start} max={semester.end} onChange={chooseStart} /></label>
          <label>{t("price")} (₪) <input type="number" name="price" min="1" step="1" required value={price} onInput={(e) => setPrice(e.currentTarget.value)} /></label>
        </div>
        {Number(price) !== full && <p class="hint">{t("pro_rata_hint")} <strong>{money(full)}</strong></p>}

        <label class="checkbox paid-check"><input type="checkbox" name="paid" checked={paid} onChange={(e) => setPaid(e.currentTarget.checked)} /> {t("paid_semester")}</label>
        {paid && (
          <fieldset>
            <div class="form-grid">
              <label>{t("payment_date")} <DateField name="pay_date" value={row.pay_date || today()} required /></label>
              <label>{t("method")}
                <select name="method" required>
                  <option value=""></option>
                  {METHODS.map((m) => <option value={m} selected={row.method === m}>{t("method_" + m)}</option>)}
                </select>
              </label>
              <label>{t("receipt")}
                <select name="receipt">
                  {RECEIPTS.map((r) => <option value={r} selected={(row.receipt ?? "pending") === r}>{t("receipt_" + r)}</option>)}
                </select>
              </label>
              <label>{t("receipt_no")} <input type="text" name="receipt_no" defaultValue={str(row.receipt_no)} /></label>
            </div>
          </fieldset>
        )}

        <label>{t("note")} <input type="text" name="note" defaultValue={str(row.note)} /></label>
        {saving.error && <p class="form-error">{t(saving.error)}</p>}
        <div class="dialog-actions">
          <button type="button" class="btn" onClick={onClose}>{t("cancel")}</button>
          <button class="btn primary">{t("save")}</button>
        </div>
      </form>
      {!row.paid && <button class="link" onClick={remove}>{t("remove_from_semester")}</button>}
    </Dialog>
  );
}

/** Change a semester's dates. */
function SemesterDialog({ semester, onClose }: { semester: Rec; onClose: () => void }) {
  const { data, t } = useApp();
  const saving = useSave(onClose);
  function save(event: Event) {
    event.preventDefault();
    const f = forms.fieldsOf(event.currentTarget as HTMLFormElement);
    saving.run(() => data.batch((b) => classes.saveSemester(b, f, semester.id)));
  }
  return (
    <Dialog title={calc.semesterName(semester as { year: number; term: string })} onClose={onClose}>
      <form onSubmit={save}>
        <div class="form-grid">
          <label>{t("first_day")} <DateField name="start" value={semester.start} required /></label>
          <label>{t("last_day")} <DateField name="end" value={semester.end} required /></label>
        </div>
        <p class="hint">{t("semester_dates_hint")}</p>
        {saving.error && <p class="form-error">{t(saving.error)}</p>}
        <div class="dialog-actions">
          <button type="button" class="btn" onClick={onClose}>{t("cancel")}</button>
          <button class="btn primary">{t("save")}</button>
        </div>
      </form>
    </Dialog>
  );
}
