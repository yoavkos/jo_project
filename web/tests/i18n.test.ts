// Port of tests/test_i18n.py — the same cases, so both apps format alike.
import { describe, expect, it } from "vitest";
import en from "../../translations/en.json";
import fr from "../../translations/fr.json";
import { formatDate, formatMoney, formatMonth, formatPercent, translate } from "../src/i18n";

describe("i18n", () => {
  it("formats money in English: shekel sign first, comma thousands, decimals only when needed", () => {
    expect(formatMoney("en", 1234.5)).toBe("₪1,234.50");
    expect(formatMoney("en", 9500)).toBe("₪9,500");
  });

  it("formats money in French: space thousands, comma decimals, shekel sign last", () => {
    expect(formatMoney("fr", 1234.5)).toBe("1 234,50 ₪");
    expect(formatMoney("fr", 9500)).toBe("9 500 ₪");
  });

  it("shows months as a short name and the year", () => {
    expect(formatMonth("en", "2026-11")).toBe("Nov 2026");
    expect(formatMonth("fr", "2027-02")).toBe("févr. 2027");
  });

  it("uses the language's decimal mark for percents", () => {
    expect(formatPercent("en", 80.8)).toBe("80.8%");
    expect(formatPercent("fr", 80.8)).toBe("80,8 %");
    expect(formatPercent("en", -12.0)).toBe("-12%");
  });

  it("shows dates without a leading zero, then the short month and year", () => {
    expect(formatDate("en", "2026-11-03")).toBe("3 Nov 2026");
    expect(formatDate("fr", "2027-02-28")).toBe("28 févr. 2027");
  });

  it("has every text in both languages", () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });

  it("falls back to the key when a text is missing", () => {
    expect(translate("en", "dashboard")).toBe("Dashboard");
    expect(translate("en", "no_such_key")).toBe("no_such_key");
  });
});
