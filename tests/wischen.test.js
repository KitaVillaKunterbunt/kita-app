// tests/wischen.test.js
// Mitteilungen wegwischen.

import { describe, it, expect, beforeEach } from "@jest/globals";
import { entferne, holeZurueck, istEntfernt, darfWeg, ungelesen } from "../src/gelesen.js";

const speicher = {};
globalThis.localStorage = {
  getItem: (k) => speicher[k] ?? null,
  setItem: (k, v) => { speicher[k] = String(v); },
};

const user = { id: "user-1", group: "Bären" };
const info = (extra = {}) => ({
  id: "e-1", title: "Diensttausch abgelehnt", body: "x", targetGroups: ["user-1"], confirmedBy: [],
  createdAt: new Date().toISOString(), type: "info", ...extra,
});

describe("Mitteilung wegwischen", () => {
  beforeEach(() => { for (const k of Object.keys(speicher)) delete speicher[k]; });

  it("ausblenden, nicht mehr zählen, zurückholen", () => {
    entferne(info(), user.id);
    expect(istEntfernt(info(), user.id)).toBe(true);
    expect(istEntfernt(info(), "user-2")).toBe(false);
    expect(ungelesen([info()], user)).toHaveLength(0);
    holeZurueck(info(), user.id);
    expect(ungelesen([info()], user)).toHaveLength(1);
  });

  it("geänderter Text erscheint wieder", () => {
    entferne(info(), user.id);
    expect(istEntfernt(info({ body: "neu" }), user.id)).toBe(false);
  });

  it("offene Tauschanfrage und unbestätigtes „Sehr wichtig“ bleiben", () => {
    expect(darfWeg(info({ type: "tausch" }), user.id)).toBe(false);
    expect(darfWeg(info({ priority: "sehrwichtig" }), user.id)).toBe(false);
    expect(darfWeg(info({ priority: "sehrwichtig", confirmedBy: ["user-1"] }), user.id)).toBe(true);
    expect(darfWeg(info(), user.id)).toBe(true);
  });
});
