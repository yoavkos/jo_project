// The classes database tabs — schools, groups, students — as classes_schools / _groups / _students.html,
// with the heading shared with class management (classes_head.html).
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import * as calc from "../calc";
import type { Rec } from "../calc";
import * as classes from "../classes";
import { Icon } from "../ui/Icon";
import { GroupDialog, SchoolDialog, StudentDialog } from "./ClassesDialogs";

type Tab = "manage" | "schools" | "groups" | "students";

/** Class management alone on the left; on the right the database tabs with the page's button. */
export function ClassesHead({ tab, button, onButton }: { tab: Tab; button?: string; onButton?: () => void }) {
  const { t } = useApp();
  return (
    <>
      <div class="page-head"><h1>{t("classes")}</h1></div>
      <div class="tabs-row">
        <nav class="tabs">
          <a href="#/classes" class={tab === "manage" ? "current" : ""}><Icon name="classes" size={16} />{t("class_management")}</a>
        </nav>
        <div class="tabs-group">
          {button && <a href="#" class="btn primary" onClick={(e) => { e.preventDefault(); onButton?.(); }}><Icon name="plus" size={16} />{button}</a>}
          <nav class="tabs">
            <a href="#/classes/schools" class={tab === "schools" ? "current" : ""}>{t("schools")}</a>
            <a href="#/classes/groups" class={tab === "groups" ? "current" : ""}>{t("groups")}</a>
            <a href="#/classes/students" class={tab === "students" ? "current" : ""}>{t("students")}</a>
          </nav>
        </div>
      </div>
    </>
  );
}

const records = (data: { readAll: () => unknown }) => data.readAll() as Record<string, Rec[]>;

/** Every school, with how many groups and active students it has. */
export function Schools() {
  const { data, t } = useApp();
  const [open, setOpen] = useState<Rec | "new" | null>(null);
  const all = records(data);
  const rows = classes.sortedSchools(all.Schools).map((school): Rec => {
    const groupIds = new Set(all.Groups.filter((g) => g.school_id === school.id).map((g) => g.id));
    return { ...school, groups: groupIds.size, students: all.Students.filter((s) => s.active && groupIds.has(s.group_id)).length };
  });
  return (
    <>
      <ClassesHead tab="schools" button={t("new_school")} onButton={() => setOpen("new")} />
      {rows.length ? (
        <table class="clickable"><tbody>
          <tr><th>{t("school")}</th><th>{t("address")}</th><th class="number">{t("groups")}</th>
            <th class="number">{t("students")}</th><th>{t("note")}</th></tr>
          {rows.map((s) => (
            <tr onClick={() => setOpen(s)}>
              <td><strong>{s.name}</strong></td><td>{s.address ?? ""}</td><td class="number">{s.groups}</td>
              <td class="number">{s.students}</td><td>{s.note ?? ""}</td>
            </tr>
          ))}
        </tbody></table>
      ) : (
        <div class="empty"><p>{t("no_schools")}</p>
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setOpen("new"); }}>{t("new_school")}</a></div>
      )}
      {open && <SchoolDialog school={open === "new" ? undefined : open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Every group, by school, then day and time. */
export function Groups() {
  const { data, t, money } = useApp();
  const [open, setOpen] = useState<Rec | "new" | null>(null);
  const all = records(data);
  const rows = classes.sortedSchools(all.Schools).flatMap((school) => classes.sortedGroups(all.Groups, school.id).map((g): Rec => ({
    ...g, school: school.name, students: all.Students.filter((s) => s.active && s.group_id === g.id).length })));
  return (
    <>
      <ClassesHead tab="groups" button={t("new_group")} onButton={() => setOpen("new")} />
      {rows.length ? (
        <table class="clickable"><tbody>
          <tr><th>{t("school")}</th><th>{t("grades")}</th><th>{t("level")}</th><th>{t("day")}</th>
            <th>{t("hours")}</th><th class="number">{t("price_per_semester")}</th><th class="number">{t("students")}</th></tr>
          {rows.map((g) => (
            <tr class={g.active ? "" : "inactive"} onClick={() => setOpen(g)}>
              <td>{g.school}</td>
              <td><strong>{g.grades}</strong>{!g.active && <> <span class="chip">{t("inactive")}</span></>}</td>
              <td>{g.level && <span class="chip">{g.level}</span>}</td>
              <td>{t("day_" + g.day)}</td>
              <td>{g.start_time}–{g.end_time}</td>
              <td class="number">{money(Number(g.price))}</td>
              <td class="number">{g.students}</td>
            </tr>
          ))}
        </tbody></table>
      ) : (
        <div class="empty"><p>{t("no_groups")}</p>
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setOpen("new"); }}>{t("new_group")}</a></div>
      )}
      {open && <GroupDialog group={open === "new" ? undefined : open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Every class student: active first, by name, with their group and semesters. */
export function Students() {
  const { data, t } = useApp();
  const [open, setOpen] = useState<Rec | "new" | null>(null);
  const all = records(data);
  const names = new Map(all.Semesters.map((s) => [s.id, calc.semesterName(s as { year: number; term: string })]));
  const rows = [...all.Students]
    .sort((a, b) => Number(!a.active) - Number(!b.active) || String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()))
    .map((student): Rec => {
      const group = student.group_id ? all.Groups.find((g) => g.id === student.group_id) : undefined;
      const semesters = all.Enrollments.filter((e) => e.student_id === student.id)
        .map((e) => ({ name: names.get(e.semester_id)!, paid: e.paid }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return { ...student, semesters, group: group && { label: classes.groupLabel(group),
        school: all.Schools.find((s) => s.id === group.school_id)!.name } };
    });
  return (
    <>
      <ClassesHead tab="students" button={t("new_student")} onButton={() => setOpen("new")} />
      {rows.length ? (
        <table class="clickable"><tbody>
          <tr><th>{t("name")}</th><th>{t("parent")}</th><th>{t("phone")}</th><th>{t("email")}</th>
            <th>{t("address")}</th><th>{t("group_name")}</th><th>{t("semesters")}</th></tr>
          {rows.map((s) => (
            <tr class={s.active ? "" : "inactive"} onClick={() => setOpen(s)}>
              <td><strong>{s.name}</strong>{!s.active && <> <span class="chip">{t("inactive")}</span></>}</td>
              <td>{s.parent ?? ""}</td>
              <td class="nowrap">{s.phone ?? ""}</td>
              <td>{s.email ?? ""}</td>
              <td>{s.address ?? ""}</td>
              <td class="nowrap">{s.group && <>{s.group.label}<br /><small class="muted">{s.group.school}</small></>}</td>
              <td class="nowrap">{s.semesters.map((sem: Rec) => <><span class={"chip " + (sem.paid ? "ok" : "")}>{sem.name}</span><br /></>)}</td>
            </tr>
          ))}
        </tbody></table>
      ) : (
        <div class="empty"><p>{t("no_students")}</p>
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setOpen("new"); }}>{t("new_student")}</a></div>
      )}
      {open && <StudentDialog student={open === "new" ? undefined : open} onClose={() => setOpen(null)} />}
    </>
  );
}
