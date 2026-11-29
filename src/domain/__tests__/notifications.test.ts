import { describe, expect, it } from "vitest";
import { planFinalizeNotifications, renderNotification } from "../notifications";

const A = (date: string, doctorId: string) => ({ date, doctorId });

describe("planFinalizeNotifications", () => {
  it("notifies every doctor with duties on a first final", () => {
    const p = planFinalizeNotifications({ versionId: "v1", monthLabel: "January 2027", next: [A("2027-01-02", "b"), A("2027-01-04", "a"), A("2027-01-06", "a")], previous: null });
    expect(p.map((x) => [x.doctorId, x.kind, x.payload.dates.length])).toEqual([["a", "shift_assigned", 2], ["b", "shift_assigned", 1]]);
    expect(p[0]!.dedupeKey).toBe("final:v1:a");
  });
  it("only notifies doctors whose duties changed when replacing a final", () => {
    const p = planFinalizeNotifications({
      versionId: "v2",
      monthLabel: "January 2027",
      previous: [A("2027-01-02", "a"), A("2027-01-03", "b"), A("2027-01-05", "c")],
      next: [A("2027-01-02", "a"), A("2027-01-03", "c"), A("2027-01-05", "c")],
    });
    expect(p.map((x) => [x.doctorId, x.kind, x.payload.dates])).toEqual([
      ["b", "schedule_updated", []],
      ["c", "schedule_updated", ["2027-01-03", "2027-01-05"]],
    ]);
  });
});

describe("renderNotification", () => {
  it("lists dates and links to the portal", () => {
    const r = renderNotification("shift_assigned", { monthLabel: "January 2027", dates: ["2027-01-02"] }, "https://x.test");
    expect(r.subject).toBe("Your duties: January 2027");
    expect(r.text).toContain("- 2027-01-02");
    expect(r.text).toContain("https://x.test/my");
  });
  it("says so when a doctor lost all duties", () => {
    expect(renderNotification("schedule_updated", { monthLabel: "M", dates: [] }, "u").text).toContain("no duties");
  });
});

describe("renderNotification (Hebrew)", () => {
  it("renders Hebrew copy with the dates", () => {
    const r = renderNotification("shift_assigned", { monthLabel: "ינואר 2027", dates: ["2027-01-02"] }, "https://x.test", "he");
    expect(r.subject).toBe("התורנויות שלך: ינואר 2027");
    expect(r.text).toContain("- 2027-01-02");
    expect(r.text).toContain("https://x.test/my");
  });
});
