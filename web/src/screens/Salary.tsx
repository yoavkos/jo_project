// School salary: one net amount per month — as in the Python app's salary pages. Adding a month that
// already has a salary asks before replacing it; a month can be edited or deleted.
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import * as forms from "../forms";
import type { Row } from "../storage/schema";
import { MonthField } from "../ui/fields";

type SalaryRow = { month: string; net: number; note: string | null };

function readForm(form: HTMLFormElement): SalaryRow {
  const fields = forms.fieldsOf(form);
  return { month: forms.month(fields), net: forms.amount(fields, "net"), note: forms.text(fields, "note") };
}

function Fields({ row }: { row?: Row }) {
  const { t } = useApp();
  return (
    <>
      <label>{t("month")} <MonthField value={row?.month as string | undefined} /></label>
      <label>{t("net")} ₪ <input type="number" name="net" min="0.01" step="0.01" required defaultValue={row?.net == null ? "" : String(row.net)} /></label>
      <label>{t("note")} <input type="text" name="note" defaultValue={(row?.note as string) ?? ""} /></label>
    </>
  );
}

export function Salary({ id }: { id?: number }) {
  const { data, t, money, month, changed, failed } = useApp();
  const [error, setError] = useState<string | null>(null);
  const [replace, setReplace] = useState<SalaryRow | null>(null);
  const [formKey, setFormKey] = useState(0); // a new key empties the add form after saving
  const rows = [...data.read("Salary")].sort((a, b) => String(b.month).localeCompare(String(a.month)));
  const forMonth = (value: string) => rows.find((row) => row.month === value);

  async function run(save: () => Promise<void>) {
    try {
      await save();
      setError(null);
      changed();
    } catch (problem) {
      setError(problem instanceof forms.FormError ? problem.key : failed(problem));
    }
  }

  function add(event: Event) {
    event.preventDefault();
    run(async () => {
      const row = readForm(event.currentTarget as HTMLFormElement);
      if (forMonth(row.month)) {
        setReplace(row);
        return;
      }
      await data.add("Salary", row);
      setFormKey((k) => k + 1);
    });
  }

  function confirmReplace() {
    run(async () => {
      const existing = forMonth(replace!.month)!;
      await data.update("Salary", existing.id as number, replace!);
      setReplace(null);
      setFormKey((k) => k + 1);
    });
  }

  if (id !== undefined) {
    const row = rows.find((r) => r.id === id);
    if (!row) return <p>{t("not_found")}</p>;
    const save = (event: Event) => {
      event.preventDefault();
      run(async () => {
        const changes = readForm(event.currentTarget as HTMLFormElement);
        const other = forMonth(changes.month);
        if (other && other.id !== id) throw new forms.FormError("error_month_taken");
        await data.update("Salary", id, changes);
        location.hash = "#/salary";
      });
    };
    return (
      <>
        <h1>{t("salary")} — {month(String(row.month))}</h1>
        {error && <p class="error">{t(error)}</p>}
        <form class="row-form" onSubmit={save}>
          <Fields row={row} />
          <button>{t("save")}</button>
          <a href="#/salary">{t("cancel")}</a>
        </form>
      </>
    );
  }

  return (
    <>
      <h1>{t("salary")}</h1>
      {replace && (
        <div class="notice">
          <p>{t("replace_question")} <strong>{month(replace.month)}</strong></p>
          <button onClick={confirmReplace}>{t("replace")}</button>
          <a href="#/salary" onClick={(e) => { e.preventDefault(); setReplace(null); }}>{t("cancel")}</a>
        </div>
      )}
      {error && <p class="error">{t(error)}</p>}
      <form class="row-form" onSubmit={add} key={formKey}>
        <Fields />
        <button>{t("add")}</button>
      </form>

      {rows.length ? (
        <table><tbody>
          <tr><th>{t("month")}</th><th>{t("net")}</th><th>{t("note")}</th><th></th></tr>
          {rows.map((row) => (
            <tr>
              <td>{month(String(row.month))}</td>
              <td class="number">{money(Number(row.net))}</td>
              <td>{row.note ?? ""}</td>
              <td class="actions">
                <a href={`#/salary/${row.id}`}>{t("edit")}</a>
                <button class="link" onClick={() => {
                  if (confirm(t("confirm_delete"))) run(() => data.delete("Salary", row.id as number));
                }}>{t("delete")}</button>
              </td>
            </tr>
          ))}
        </tbody></table>
      ) : <p>{t("no_rows")}</p>}
    </>
  );
}
