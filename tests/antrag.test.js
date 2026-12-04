// tests/antrag.test.js
// Auswahl der Dienste beim Diensttausch.

import { describe, it, expect } from "@jest/globals";
import { shiftLabel, tauschbareWochen } from "../src/screens/antrag.js";

const dienst = (date, type = "frueh") => ({ id: date, date, type, startTime: "07:30", endTime: "16:00" });

describe("Dienstauswahl beim Tausch", () => {
  it("kurze Beschriftung", () => {
    expect(shiftLabel(dienst("2026-12-21"))).toBe("Mo 21.12. · 07:30–16:00");
  });

  it("nur ab heute, ohne Urlaub, sortiert und nach Woche gruppiert", () => {
    const liste = [dienst("2026-12-21"), dienst("2026-12-01"), dienst("2026-12-04"), dienst("2026-12-22", "urlaub"), dienst("2027-01-04")];
    const wochen = tauschbareWochen(liste, "2026-12-04");
    expect(wochen.map(([n, d]) => [n, d.map((x) => x.date)])).toEqual([
      ["Woche 49", ["2026-12-04"]],
      ["Woche 52", ["2026-12-21"]],
      ["Woche 1", ["2027-01-04"]],
    ]);
  });
});
