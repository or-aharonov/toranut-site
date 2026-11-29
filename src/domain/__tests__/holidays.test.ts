import { describe, expect, it } from "vitest";
import { hebcalUrl, parseHebcal } from "../holidays";

describe("hebcalUrl", () => {
  it("requests the Israel schedule for the whole year", () => {
    const u = hebcalUrl(2027);
    expect(u).toContain("year=2027");
    expect(u).toContain("i=on");
    expect(u).toContain("cfg=json");
  });
});

describe("parseHebcal", () => {
  it("keeps all-day holidays, flags eves, sorts and de-duplicates", () => {
    const rows = parseHebcal({
      items: [
        { title: "Pesach I", date: "2027-04-22", category: "holiday", hebrew: "פסח א׳" },
        { title: "Erev Pesach", date: "2027-04-21", category: "holiday", hebrew: "ערב פסח" },
        { title: "Erev Pesach", date: "2027-04-21", category: "holiday", hebrew: "ערב פסח" },
        { title: "Candle lighting: 5:11pm", date: "2027-04-21T17:11:00+03:00", category: "candles" },
        { title: "Parashat Tzav", date: "2027-04-17", category: "parashat" },
        { title: "No date", category: "holiday" },
        { title: "", date: "2027-05-01", category: "holiday" },
        { title: "Yom HaAtzma'ut", date: "2027-05-12", category: "holiday" },
      ],
    });
    expect(rows).toEqual([
      { day: "2027-04-21", name_he: "ערב פסח", name_en: "Erev Pesach", is_eve: true },
      { day: "2027-04-22", name_he: "פסח א׳", name_en: "Pesach I", is_eve: false },
      { day: "2027-05-12", name_he: "Yom HaAtzma'ut", name_en: "Yom HaAtzma'ut", is_eve: false },
    ]);
  });
  it("returns nothing for malformed input", () => {
    expect(parseHebcal(null)).toEqual([]);
    expect(parseHebcal({})).toEqual([]);
    expect(parseHebcal({ items: "x" })).toEqual([]);
  });
});
