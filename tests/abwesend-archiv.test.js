// tests/abwesend-archiv.test.js
import { describe, it, expect } from "@jest/globals";
import { timeText } from "../src/screens/team.js";
import { shiftTypeLabel, shiftKind } from "../src/utils.js";
import { antragArchivieren, archivierteAntraege } from "../src/gelesen.js";

const speicher = {};
globalThis.localStorage = { getItem: (k) => speicher[k] ?? null, setItem: (k, v) => { speicher[k] = String(v); } };

describe("abwesend", () => {
  it("krank gemeldete Kollegin steht als abwesend, nicht als frei", () => {
    expect(timeText({ type: "abwesend" })).toBe("abwesend");
    expect(timeText({ type: "frei" })).toBe("frei");
    expect(shiftTypeLabel({ type: "abwesend" })).toBe("Abwesend");
    expect(shiftKind({ type: "abwesend" })).toBe("abwesend");
  });
});

describe("Antrags-Archiv", () => {
  it("ablegen, je Person getrennt, zurückholen", () => {
    antragArchivieren("a1", "user-1");
    antragArchivieren("a1", "user-1");
    expect(archivierteAntraege("user-1")).toEqual(["a1"]);
    expect(archivierteAntraege("user-2")).toEqual([]);
    antragArchivieren("a1", "user-1", false);
    expect(archivierteAntraege("user-1")).toEqual([]);
  });
});
