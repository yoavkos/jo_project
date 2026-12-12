// The classes database pop-ups, as dialog_school / dialog_group / dialog_student.html. The group
// window opens small from the student window ("+ New group", with the chosen school), and the
// school window opens small from the group window ("+ New school"); what they make is then chosen.
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import type { Rec } from "../calc";
import * as classes from "../classes";
import { today } from "../common";
import * as forms from "../forms";
import { Dialog } from "../ui/Dialog";
import { TimeSelect } from "../ui/fields";
import { useSave } from "../ui/save";

const str = (value: unknown) => (value == null ? "" : String(value));

function Actions({ error, onClose }: { error: string | null; onClose: () => void }) {
  const { t } = useApp();
  return (
    <>
      {error && <p class="form-error">{t(error)}</p>}
      <div class="dialog-actions">
        <button type="button" class="btn" onClick={onClose}>{t("cancel")}</button>
        <button class="btn primary">{t("save")}</button>
      </div>
    </>
  );
}

/** Add or edit a school; onSaved gets its id (the small window from the group pop-up). */
export function SchoolDialog({ school, small = false, onClose, onSaved }:
  { school?: Rec; small?: boolean; onClose: () => void; onSaved?: (id: number) => void }) {
  const { data, t } = useApp();
  const saving = useSave(onClose);
  const inUse = school && data.read("Groups").some((g) => g.school_id === school.id);
  function save(event: Event) {
    event.preventDefault();
    const f = forms.fieldsOf(event.currentTarget as HTMLFormElement);
    saving.run(async () => {
      const id = await data.batch((b) => classes.saveSchool(b, f, school?.id));
      onSaved?.(id); // saved first: an optional call skips its arguments when there is no onSaved
    });
  }
  function remove() {
    if (school && confirm(t("confirm_delete"))) saving.run(() => data.delete("Schools", school.id));
  }
  return (
    <Dialog title={t(school ? "edit_school" : "new_school")} small={small} onClose={onClose}>
      <form onSubmit={save}>
        <label>{t("name")} <input type="text" name="name" defaultValue={str(school?.name)} required autofocus /></label>
        <label>{t("address")} <input type="text" name="address" defaultValue={str(school?.address)} /></label>
        <label>{t("note")} <input type="text" name="note" defaultValue={str(school?.note)} /></label>
        <Actions error={saving.error} onClose={onClose} />
      </form>
      {school && (inUse ? <p class="hint">{t("school_in_use_hint")}</p>
        : <button class="link" onClick={remove}>{t("delete_school")}</button>)}
    </Dialog>
  );
}

/** Add or edit a group of a school from the list. small: opened from the student pop-up. */
export function GroupDialog({ group, schoolId, small = false, onClose, onSaved }:
  { group?: Rec; schoolId?: string; small?: boolean; onClose: () => void; onSaved?: (ids: { schoolId: number; groupId: number }) => void }) {
  const { data, t } = useApp();
  const saving = useSave(onClose);
  const schools = classes.sortedSchools(data.read("Schools") as Rec[]);
  const [school, setSchool] = useState(str(group?.school_id) || schoolId || "");
  const [start, setStart] = useState(str(group?.start_time));
  const [end, setEnd] = useState(str(group?.end_time));
  const [newSchool, setNewSchool] = useState(false);
  const inUse = group && (data.read("Students").some((s) => s.group_id === group.id)
    || data.read("Enrollments").some((e) => e.group_id === group.id));

  /** Choosing the start suggests an end 45 minutes later. */
  function chooseStart(time: string) {
    setStart(time);
    const [h, m] = time.split(":");
    if (!h || !m) return;
    const total = (Number(h) * 60 + Number(m) + 45) % (24 * 60);
    setEnd(`${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`);
  }

  function save(event: Event) {
    event.preventDefault();
    const f = forms.fieldsOf(event.currentTarget as HTMLFormElement);
    if (!group) f.active = "on";
    saving.run(async () => {
      const ids = await data.batch((b) => classes.saveGroup(b, f, group?.id));
      onSaved?.(ids);
    });
  }
  function remove() {
    if (group && confirm(t("confirm_delete"))) saving.run(() => data.delete("Groups", group.id));
  }

  return (
    <Dialog title={t(group ? "edit_group" : "new_group")} small={small} onClose={onClose}>
      <form onSubmit={save}>
        {schools.length ? (
          <div class="picker-row">
            <label class="grow">{t("school")}
              <select name="school_id" required value={school} onChange={(e) => setSchool(e.currentTarget.value)}>
                <option value="">{t("choose_school")}</option>
                {schools.map((s) => <option value={String(s.id)}>{s.name}</option>)}
              </select>
            </label>
            {!small && <a href="#" class="link-button" onClick={(e) => { e.preventDefault(); setNewSchool(true); }}>+ {t("new_school")}</a>}
          </div>
        ) : <p class="left-box short">{t("add_school_first")}</p>}
        <div class="form-grid">
          <label>{t("grades")} <input type="text" name="grades" defaultValue={str(group?.grades)} placeholder={t("grades_placeholder")} required /></label>
          <label>{t("level")}
            <select name="level">
              <option value=""></option>
              {classes.LEVELS.map((l) => <option value={l} selected={group?.level === l}>{l}</option>)}
              {group?.level && !classes.LEVELS.includes(group.level) && <option value={group.level} selected>{group.level}</option>}
            </select>
          </label>
        </div>
        <div class="form-grid three">
          <label>{t("day")}
            <select name="day" required>
              {classes.DAYS.map((d) => <option value={d} selected={group?.day === d}>{t("day_" + d)}</option>)}
            </select>
          </label>
          <label>{t("from_time")} <TimeSelect name="start_time" value={start} onChange={chooseStart} /></label>
          <label>{t("to_time")} <TimeSelect name="end_time" value={end} onChange={setEnd} /></label>
        </div>
        <label>{t("price_per_semester")} (₪) <input type="number" name="price" min="1" step="1" defaultValue={str(group?.price)} required /></label>
        <label>{t("note")} <input type="text" name="note" defaultValue={str(group?.note)} /></label>
        {group && <>
          <label class="checkbox"><input type="checkbox" name="active" defaultChecked={Boolean(group.active)} /> {t("active")}</label>
          <p class="hint">{t("group_price_hint")}</p>
        </>}
        <Actions error={saving.error} onClose={onClose} />
      </form>
      {group && (inUse ? <p class="hint">{t("group_in_use_hint")}</p>
        : <button class="link" onClick={remove}>{t("delete_group")}</button>)}
      {newSchool && <SchoolDialog small onClose={() => setNewSchool(false)} onSaved={(id) => setSchool(String(id))} />}
    </Dialog>
  );
}

export type StudentPrefill = { student: Rec; schoolId?: number; groupId?: number; semesters: string[] };

/** Add or edit a class student: details, school then group, and the semesters they study in.
 *  prefill: a new student's starting details (from a registration); onSaved gets the student's id. */
export function StudentDialog({ student, prefill, onClose, onSaved }:
  { student?: Rec; prefill?: StudentPrefill; onClose: () => void; onSaved?: (id: number) => void }) {
  const { data, t } = useApp();
  const saving = useSave(onClose);
  const all = data.readAll() as unknown as Record<string, Rec[]>;
  const now = today();
  const enrolled = new Map(all.Enrollments.filter((e) => student && e.student_id === student.id).map((e) => [e.semester_id, e]));
  const ownGroup = student ? all.Groups.find((g) => g.id === student.group_id) : undefined;
  const start = student ?? prefill?.student; // the details the fields start with
  const [school, setSchool] = useState(str(ownGroup?.school_id ?? prefill?.schoolId));
  const [group, setGroup] = useState(str(student?.group_id ?? prefill?.groupId));
  const [newGroup, setNewGroup] = useState(false);
  const schools = classes.sortedSchools(all.Schools);
  const groups = classes.groupOptions(all, student?.group_id).filter((g) => String(g.school_id) === school);
  const choices = classes.semesterChoices(all, enrolled, now);
  const hasPaid = [...enrolled.values()].some((e) => e.paid);

  function chooseSchool(id: string) {
    setSchool(id);
    if (!all.Groups.some((g) => String(g.id) === group && String(g.school_id) === id)) setGroup("");
  }

  function save(event: Event) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const f = forms.fieldsOf(form);
    if (!student) f.active = "on";
    // ticked semesters, plus the paid ones (shown ticked and locked)
    const ticked = [...form.querySelectorAll<HTMLInputElement>("input[name=semesters]")].filter((box) => box.checked).map((box) => box.value);
    saving.run(async () => {
      const id = await data.batch((b) => classes.saveStudent(b, f, ticked, now, student?.id));
      onSaved?.(id);
    });
  }

  function remove() {
    if (!student || !confirm(t("confirm_delete"))) return;
    saving.run(() => data.batch((b) => {
      for (const e of all.Enrollments.filter((e) => e.student_id === student.id)) b.delete("Enrollments", e.id);
      b.delete("Students", student.id);
    }));
  }

  return (
    <Dialog title={t(student ? "edit_student" : "new_student")} onClose={onClose}>
      <form onSubmit={save}>
        <label>{t("name")} <input type="text" name="name" defaultValue={str(start?.name)} required autofocus /></label>
        <div class="form-grid">
          <label>{t("parent")} <input type="text" name="parent" defaultValue={str(start?.parent)} /></label>
          <label>{t("phone")} <input type="tel" name="phone" defaultValue={str(start?.phone)} /></label>
          <label>{t("email")} <input type="email" name="email" defaultValue={str(start?.email)} /></label>
          <label>{t("address")} <input type="text" name="address" defaultValue={str(start?.address)} /></label>
        </div>
        <div class="form-grid">
          <label>{t("school")}
            <select name="school_id" required value={school} onChange={(e) => chooseSchool(e.currentTarget.value)}>
              <option value="">{t("choose_school")}</option>
              {schools.map((s) => <option value={String(s.id)}>{s.name}</option>)}
            </select>
          </label>
          <label>{t("group_name")}
            <select name="group_id" required value={group} onChange={(e) => setGroup(e.currentTarget.value)}>
              <option value="">{t("choose_group")}</option>
              {groups.map((g) => <option value={String(g.id)}>{classes.groupOptionLabel(g, t("day_" + g.day))}</option>)}
            </select>
          </label>
        </div>
        <a href="#" class="link-button new-group-link" onClick={(e) => { e.preventDefault(); setNewGroup(true); }}>+ {t("new_group")}</a>

        <fieldset>
          <legend class="field-legend">{t("semesters")}</legend>
          <div class="check-list">
            {choices.map((s) => (
              <label class={"checkbox " + (s.paid ? "locked" : "")} title={s.paid ? t("paid_semester_locked") : undefined}>
                <input type="checkbox" name="semesters" value={s.key} defaultChecked={s.ticked || Boolean(prefill?.semesters.includes(s.key))} disabled={s.paid}
                       ref={(box) => { if (box && s.paid) box.checked = true; }} />
                {s.name}{s.paid && <> <span class="chip ok">{t("paid")}</span></>}
              </label>
            ))}
          </div>
          <p class="hint">{t("semesters_hint")}</p>
        </fieldset>

        <label>{t("note")} <input type="text" name="note" defaultValue={str(start?.note)} /></label>
        {student && <label class="checkbox"><input type="checkbox" name="active" defaultChecked={Boolean(student.active)} /> {t("active")}</label>}
        <Actions error={saving.error} onClose={onClose} />
      </form>
      {student && !hasPaid && <button class="link" onClick={remove}>{t("delete_student")}</button>}
      {newGroup && (
        <GroupDialog small schoolId={school} onClose={() => setNewGroup(false)}
          onSaved={({ schoolId, groupId }) => { setSchool(String(schoolId)); setGroup(String(groupId)); }} />
      )}
    </Dialog>
  );
}
