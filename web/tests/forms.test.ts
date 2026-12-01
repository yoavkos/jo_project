// Port of tests/test_forms.py — good values come back clean, bad ones fail with the right message.
import { describe, expect, it } from "vitest";
import * as forms from "../src/forms";

describe("good values", () => {
  it.each([
    [(f: forms.Fields) => forms.month(f), { month: "2026-11" }, "2026-11"],
    [(f: forms.Fields) => forms.date(f), { date: "2027-01-03" }, "2027-01-03"],
    [(f: forms.Fields) => forms.amount(f, "x"), { x: "150" }, 150],
    [(f: forms.Fields) => forms.amount(f, "x"), { x: "99.999" }, 100],
    [(f: forms.Fields) => forms.count(f, "x"), { x: "10" }, 10],
    [(f: forms.Fields) => forms.count(f, "x", true), { x: "" }, 0],
    [(f: forms.Fields) => forms.text(f, "x"), { x: "  " }, null],
    [(f: forms.Fields) => forms.choice(f, "x", ["bit", "cash"]), { x: "bit" }, "bit"],
    [(f: forms.Fields) => forms.time(f), { time_h: "16", time_m: "30" }, "16:30"],
    [(f: forms.Fields) => forms.time(f), { time_h: "00", time_m: "55" }, "00:55"],
    [(f: forms.Fields) => forms.email(f), { email: " dana@mail.com " }, "dana@mail.com"],
    [(f: forms.Fields) => forms.email(f), { email: "" }, null],
    [(f: forms.Fields) => forms.amount(f, "x", true), { x: "150" }, 150],
  ])("%#", (check, form, expected) => {
    expect(check(form)).toBe(expected);
  });
});

describe("bad values", () => {
  it.each([
    [(f: forms.Fields) => forms.month(f), { month: "2026-13" }, "error_month"],
    [(f: forms.Fields) => forms.date(f), { date: "2027-02-30" }, "error_date"],
    [(f: forms.Fields) => forms.date(f), { date: "" }, "error_date"],
    [(f: forms.Fields) => forms.amount(f, "x"), { x: "-5" }, "error_amount"],
    [(f: forms.Fields) => forms.amount(f, "x"), { x: "Infinity" }, "error_amount"],
    [(f: forms.Fields) => forms.amount(f, "x"), { x: "" }, "error_amount"],
    [(f: forms.Fields) => forms.count(f, "x"), { x: "0" }, "error_count"],
    [(f: forms.Fields) => forms.count(f, "x", true), { x: "2.5" }, "error_count"],
    [(f: forms.Fields) => forms.count(f, "x", true), { x: "-1" }, "error_count"],
    [(f: forms.Fields) => forms.text(f, "x", true), {}, "error_name"],
    [(f: forms.Fields) => forms.choice(f, "x", ["bit"]), { x: "gold" }, "error_choice"],
    [(f: forms.Fields) => forms.time(f), { time_h: "24", time_m: "00" }, "error_time"],
    [(f: forms.Fields) => forms.time(f), { time_h: "16", time_m: "32" }, "error_time"],
    [(f: forms.Fields) => forms.email(f), { email: "dana@" }, "error_email"],
    [(f: forms.Fields) => forms.amount(f, "x", true), { x: "150.5" }, "error_whole_amount"],
    [(f: forms.Fields) => forms.time(f), { time_h: "4pm", time_m: "00" }, "error_time"],
  ])("%#", (check, form, key) => {
    expect(() => check(form)).toThrow(forms.FormError);
    try {
      check(form);
    } catch (error) {
      expect((error as forms.FormError).key).toBe(key);
    }
  });
});
