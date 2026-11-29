import { describe, expect, it } from "vitest";
import { addDays, checkCompUse, compDisplayState, compWindow, dayOfWeek, earnsCompDay } from "../comp";

describe("dates", () => {
  it("computes weekday and offsets", () => {
    expect(dayOfWeek("2027-01-08")).toBe(5); // Friday
    expect(dayOfWeek("2027-01-09")).toBe(6); // Saturday
    expect(addDays("2027-01-30", 3)).toBe("2027-02-02");
  });
});

describe("earnsCompDay", () => {
  it("is true only for Friday and Saturday", () => {
    expect(earnsCompDay("2027-01-08")).toBe(true);
    expect(earnsCompDay("2027-01-09")).toBe(true);
    expect(earnsCompDay("2027-01-07")).toBe(false);
  });
});

describe("compWindow", () => {
  it("runs from the Sunday of the duty week to the Thursday of the next week (Friday duty)", () => {
    expect(compWindow("2027-01-08")).toEqual({ valid_from: "2027-01-03", valid_until: "2027-01-14" });
  });
  it("uses the same window for the Saturday of that week", () => {
    expect(compWindow("2027-01-09")).toEqual({ valid_from: "2027-01-03", valid_until: "2027-01-14" });
  });
  it("crosses month and year boundaries", () => {
    expect(compWindow("2027-01-01")).toEqual({ valid_from: "2026-12-27", valid_until: "2027-01-07" });
  });
});

describe("checkCompUse", () => {
  const w = compWindow("2027-01-08");
  it("accepts Sunday to Thursday inside the window", () => {
    expect(checkCompUse(w, "2027-01-03")).toEqual({ ok: true });
    expect(checkCompUse(w, "2027-01-14")).toEqual({ ok: true });
  });
  it("rejects Friday and Saturday", () => {
    expect(checkCompUse(w, "2027-01-08")).toMatchObject({ ok: false });
    expect(checkCompUse(w, "2027-01-09")).toMatchObject({ ok: false });
  });
  it("rejects dates before and after the window", () => {
    expect(checkCompUse(w, "2027-01-02")).toMatchObject({ ok: false });
    expect(checkCompUse(w, "2027-01-17")).toMatchObject({ ok: false });
  });
});

describe("compDisplayState", () => {
  it("derives expiry from the window end", () => {
    expect(compDisplayState({ state: "earned", valid_until: "2027-01-14" }, "2027-01-14")).toBe("open");
    expect(compDisplayState({ state: "earned", valid_until: "2027-01-14" }, "2027-01-15")).toBe("expired");
    expect(compDisplayState({ state: "used", valid_until: "2020-01-01" }, "2027-01-15")).toBe("used");
    expect(compDisplayState({ state: "void", valid_until: "2020-01-01" }, "2027-01-15")).toBe("void");
  });
});
