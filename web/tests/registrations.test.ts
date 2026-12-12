// The registration form's answers turned into a student or a client.
import { describe, expect, it } from "vitest";
import type { CalcData } from "../src/calc";
import { clientPrefill, matchGroup, studentPrefill, waiting } from "../src/registrations";

const data: CalcData = {
  Schools: [{ id: 1, name: "Meron" }, { id: 2, name: "Arbel" }],
  Groups: [
    { id: 10, school_id: 1, grades: "Kita א-ב", level: "Module 1", day: "sun", start_time: "15:30", active: true },
    { id: 11, school_id: 1, grades: "Kita ג-ד", level: "Module 2", day: "sun", start_time: "14:45", active: true },
    { id: 12, school_id: 2, grades: "Kita א-ב", level: "Module 1", day: "mon", start_time: "16:00", active: true },
    { id: 13, school_id: 2, grades: "Kita ג-ד", level: "Module 1", day: "wed", start_time: "16:00", active: true },
  ],
  Registrations: [
    { id: 2, received: "2026-12-12T16:25:26", status: "new", child: "Noa" },
    { id: 1, received: "2026-12-12T16:24:16", child: "Adi" },
    { id: 3, received: "2026-12-10T10:00:00", status: "added", child: "Old" },
  ],
};

describe("registrations", () => {
  it("lists the waiting ones, oldest first", () => {
    expect(waiting(data).map((r) => r.child)).toEqual(["Adi", "Noa"]);
  });

  it("finds the group by school and module, ignoring case and spaces", () => {
    expect(matchGroup(data, " meron ", "module 2").group?.id).toBe(11);
    expect(matchGroup(data, "Meron", "Kita ג-ד").group?.id).toBe(11); // an early answer, by class
    expect(matchGroup(data, "Meron", "Module 6")).toEqual({ school: data.Schools![0], group: undefined });
    expect(matchGroup(data, "Arbel", "Module 1").group).toBeUndefined(); // two groups: she chooses
    expect(matchGroup(data, "Unknown", "Module 1")).toEqual({});
  });

  it("pre-fills a student for both semesters of the school year, keeping birth date and payment in the note", () => {
    const registration = { child: "Adi Cohen", parent: "Dana", phone: "054", email: "d@x.com", address: null, birth: "2019-03-02",
                           payment: "Chèques", notes: "", school: "Meron", grade: "Module 1" };
    const prefill = studentPrefill(data, registration, "2026-12-12", { birth: "Born", payment: "Payment", notes: "Notes" });
    expect(prefill).toMatchObject({ schoolId: 1, groupId: 10, semesters: ["2026-S1", "2026-S2"] });
    expect(prefill.student).toMatchObject({ name: "Adi Cohen", parent: "Dana", phone: "054", email: "d@x.com",
                                            note: "Born: 2019-03-02 · Payment: Chèques" });
  });

  it("pre-fills a client with the wished times, payment and level in the note", () => {
    const client = clientPrefill({ child: "Noa", private_when: "Dimanche 16:00, Mardi 17:00", payment: "PayBox", private_level: "CE1" },
                                 { birth: "Born", when: "When", payment: "Payment", level: "Level", notes: "Notes" });
    expect(client).toMatchObject({ name: "Noa", note: "When: Dimanche 16:00, Mardi 17:00 · Payment: PayBox · Level: CE1" });
  });
});
