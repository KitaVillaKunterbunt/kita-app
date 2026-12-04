import { isArchived, ungelesen, markiereGelesen, istSchonFaellig } from "../src/gelesen.js";

const speicher = {};
globalThis.localStorage = { getItem: (k) => speicher[k] ?? null, setItem: (k, v) => { speicher[k] = String(v); } };

const user = { id: "user-11", group: "Bären (Ü3)" };
const n = (id, datum, ziel, body = "x") => ({ id, datum, createdAt: "2026-12-03T10:00:00Z", title: "t", body, targetGroups: [ziel], priority: "normal", type: "info", confirmedBy: [] });
const am = (s) => new Date(s + "T09:00:00");

test("Termin bleibt bis zu seinem Tag aktuell, auch nach mehr als 30 Tagen", () => {
  const t = n("wp-abc", "2027-01-12", "alle");
  expect(isArchived(t, am("2027-01-05"))).toBe(false);
  expect(isArchived(t, am("2027-01-12"))).toBe(false);
  expect(isArchived(t, am("2027-01-13"))).toBe(true);
});

test("Kommentar bleibt bis zum Ende seiner Woche", () => {
  const k = n("wp-k-2026-12-14-11", "2026-12-14", "user-11");
  expect(isArchived(k, am("2026-12-20"))).toBe(false);
  expect(isArchived(k, am("2026-12-21"))).toBe(true);
});

test("Zählt nur Eigenes und verschwindet nach dem Lesen; geänderter Text zählt wieder", () => {
  const liste = [n("wp-1", "2026-12-15", "alle"), n("wp-2", "2026-12-15", "Bären (Ü3)"), n("wp-k-2026-12-14-11", "2026-12-14", "user-11"),
    n("wp-3", "2026-12-15", "Dino (Ü3)"), n("wp-k-2026-12-14-9", "2026-12-14", "user-9")];
  const jetzt = am("2026-12-14");
  expect(ungelesen(liste, user, jetzt)).toHaveLength(3);
  markiereGelesen(liste, user);
  expect(ungelesen(liste, user, jetzt)).toHaveLength(0);
  liste[2] = { ...liste[2], body: "neu" };
  expect(ungelesen(liste, user, jetzt)).toHaveLength(1);
});

test("Dienstplan-Infos erscheinen erst ab dem Freitag davor", () => {
  const kommentar = n("wp-k-2026-12-28-11", "2026-12-28", "user-11");
  const termin = n("wp-abc", "2026-12-30", "alle");
  for (const x of [kommentar, termin]) {
    expect(istSchonFaellig(x, am("2026-12-24"))).toBe(false);
    expect(istSchonFaellig(x, am("2026-12-25"))).toBe(true);
  }
  expect(istSchonFaellig(n("alt-1", "2027-03-01", "alle"), am("2026-12-01"))).toBe(true);
});
