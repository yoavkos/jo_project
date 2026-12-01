// Expenses: what the business spends — one-time, or spread over months (a yearly subscription).
// As in expenses.py and templates/expenses.html + dialog_expense.html.
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import * as calc from "../calc";
import { today, trackedMonth } from "../common";
import * as forms from "../forms";
import type { Row } from "../storage/schema";
import { Dialog } from "../ui/Dialog";
import { DateField } from "../ui/fields";
import { Icon } from "../ui/Icon";

export const CATEGORIES = ["materials", "software", "equipment", "travel", "phone", "training", "marketing", "other"];
export const EXPENSE_METHODS = ["card", "bit", "paybox", "transfer", "cash", "cheque"];

export function Expenses({ query }: { query: URLSearchParams }) {
  const { data, t, money, month: monthName, day } = useApp();
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const asked = query.get("month") ?? "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : trackedMonth();
  const all = data.readAll();

  const rows = [...data.read("Expenses")]
    .sort((a, b) => (a.date === b.date ? Number(b.id) - Number(a.id) : String(b.date).localeCompare(String(a.date))))
    .flatMap((expense) => {
      const months = calc.expenseMonths(expense);
      if (!months.includes(month)) return [];
      return [{ ...expense, share: calc.pyRound(calc.expenseShare(expense, month), 2), part: months.indexOf(month) + 1, parts: months.length } as calc.Rec];
    });
  const totals = calc.expensesMonth(all, month);
  const yearCost = calc.pyRound(calc.monthsBetween(`${month.slice(0, 4)}-01`, month)
    .reduce((sum, m) => sum + calc.expensesMonth(all, m).cost, 0), 2);

  return (
    <>
      <div class="page-head split">
        <h1>{t("expenses")}</h1>
        <a href="#" class="btn primary" onClick={(e) => { e.preventDefault(); setEditing("new"); }}>
          <Icon name="plus" size={16} />{t("new_expense")}
        </a>
      </div>

      <div class="toolbar">
        <div class="month-nav">
          <a href={`#/expenses?month=${calc.addMonths(month, -1)}`} class="icon-button" aria-label="←">‹</a>
          <strong>{monthName(month)}</strong>
          <a href={`#/expenses?month=${calc.addMonths(month, 1)}`} class="icon-button" aria-label="→">›</a>
        </div>
      </div>

      <div class="stats three">
        <div class="stat highlight"><small>{t("expense_cost_month")}</small><strong>{money(totals.cost)}</strong>
          <small>{t("expense_cost_month_hint")}</small></div>
        <div class="stat"><small>{t("expense_paid_month")}</small><strong>{money(totals.paid)}</strong>
          <small>{t("expense_paid_month_hint")}</small></div>
        <div class="stat"><small>{t("expense_year_so_far")} {month.slice(0, 4)}</small><strong>{money(yearCost)}</strong>
          <small>{t("expense_year_hint")}</small></div>
      </div>

      {rows.length ? (
        <table class="clickable spaced"><tbody>
          <tr><th>{t("date")}</th><th>{t("expense")}</th><th>{t("category")}</th><th>{t("method")}</th>
            <th class="number">{t("amount")}</th><th class="number">{t("this_month_share")}</th><th>{t("invoice")}</th></tr>
          {rows.map((e) => (
            <tr onClick={() => setEditing(e)}>
              <td class="nowrap">{day(String(e.date))}</td>
              <td><strong>{e.name}</strong>{e.description && <><br /><small class="muted">{e.description}</small></>}</td>
              <td><span class="chip">{t("category_" + e.category)}</span></td>
              <td>{t("method_" + e.method)}</td>
              <td class="number">{money(Number(e.amount))}</td>
              <td class="number"><strong>{money(e.share)}</strong>
                {e.parts > 1 && <><br /><small class="muted">{e.part}/{e.parts} {t("months_short")}</small></>}</td>
              <td>{e.invoice ? <span class="chip ok">✓</span> : <span class="chip warn">{t("no")}</span>}</td>
            </tr>
          ))}
        </tbody></table>
      ) : (
        <div class="empty"><p>{t("no_expenses_month")}</p>
          <a href="#" class="btn" onClick={(e) => { e.preventDefault(); setEditing("new"); }}>{t("new_expense")}</a></div>
      )}

      {editing && <ExpenseDialog expense={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Add or edit an expense. */
function ExpenseDialog({ expense, onClose }: { expense: Row | null; onClose: () => void }) {
  const { data, t, changed, failed } = useApp();
  const [error, setError] = useState<string | null>(null);
  const [spread, setSpread] = useState(Number(expense?.months ?? 1) > 1);
  const value = (key: string) => (expense?.[key] == null ? "" : String(expense[key]));

  async function save(event: Event) {
    event.preventDefault();
    try {
      const f = forms.fieldsOf(event.currentTarget as HTMLFormElement);
      const row = {
        name: forms.text(f, "name", true), description: forms.text(f, "description"), date: forms.date(f),
        amount: forms.amount(f, "amount"), category: forms.choice(f, "category", CATEGORIES),
        method: forms.choice(f, "method", EXPENSE_METHODS), months: spread ? forms.count(f, "months") : 1,
        invoice: f.invoice === "on",
      };
      if (row.months > 60) throw new forms.FormError("error_months");
      if (expense) await data.update("Expenses", expense.id as number, row);
      else await data.add("Expenses", row);
      changed();
      onClose();
    } catch (problem) {
      setError(problem instanceof forms.FormError ? problem.key : failed(problem));
    }
  }

  async function remove() {
    if (!expense || !confirm(t("confirm_delete"))) return;
    try {
      await data.delete("Expenses", expense.id as number);
      changed();
      onClose();
    } catch (problem) {
      setError(failed(problem));
    }
  }

  return (
    <Dialog title={t(expense ? "edit_expense" : "new_expense")} onClose={onClose}>
      <form onSubmit={save}>
        <label>{t("expense_name")} <input type="text" name="name" defaultValue={value("name")} placeholder={t("expense_name_placeholder")} required autofocus /></label>
        <label>{t("description")} <input type="text" name="description" defaultValue={value("description")} /></label>
        <div class="form-grid">
          <label>{t("payment_date")} <DateField value={expense ? value("date") : today()} required /></label>
          <label>{t("amount")} (₪) <input type="number" name="amount" min="0.01" step="any" defaultValue={value("amount")} required /></label>
          <label>{t("category")}
            {/* a select's starting choice is marked on its option: Preact ignores defaultValue on <select> */}
            <select name="category" required>
              <option value=""></option>
              {CATEGORIES.map((c) => <option value={c} selected={value("category") === c}>{t("category_" + c)}</option>)}
            </select>
          </label>
          <label>{t("method")}
            <select name="method" required>
              <option value=""></option>
              {EXPENSE_METHODS.map((m) => <option value={m} selected={value("method") === m}>{t("method_" + m)}</option>)}
            </select>
          </label>
        </div>

        <label class="checkbox"><input type="checkbox" checked={spread} onChange={(e) => setSpread(e.currentTarget.checked)} /> {t("spread_expense")}</label>
        {spread && (
          <fieldset>
            <label>{t("spread_months")} <input type="number" name="months" min="2" max="60" step="1" required
              defaultValue={Number(expense?.months ?? 1) > 1 ? value("months") : "12"} /></label>
            <p class="hint">{t("spread_expense_hint")}</p>
          </fieldset>
        )}

        <label class="checkbox"><input type="checkbox" name="invoice" defaultChecked={expense ? Boolean(expense.invoice) : true} /> {t("have_invoice")}</label>
        {error && <p class="form-error">{t(error)}</p>}
        <div class="dialog-actions">
          <button type="button" class="btn" onClick={onClose}>{t("cancel")}</button>
          <button class="btn primary">{t("save")}</button>
        </div>
      </form>
      {expense && <button class="link" onClick={remove}>{t("delete_expense")}</button>}
    </Dialog>
  );
}
