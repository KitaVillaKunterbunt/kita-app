// tests/post.test.js
// Verschlüsseltes Postfach zwischen App und Leitungstool.

import { describe, it, expect, beforeAll } from "@jest/globals";
import { webcrypto } from "node:crypto";
import { neueSchluessel, zugangPacken, zugangOeffnen, verpacken, auspacken, antraegeAus } from "../src/post.js";

if (!globalThis.crypto?.subtle) globalThis.crypto = webcrypto;

const zugaenge = {};
beforeAll(async () => {
  const ids = ["leitung", "user-1", "user-2", "user-3"];
  const keys = {};
  for (const id of ids) keys[id] = await neueSchluessel();
  const pub = Object.fromEntries(ids.map((id) => [id, keys[id].oeffentlich]));
  for (const id of ids) zugaenge[id] = { ich: id, pub, privat: keys[id].privat };
});

describe("Verschlüsselung", () => {
  const inhalt = { art: "a", id: "x1", userId: "user-1", note: "Arzttermin" };

  it("Empfänger und Absender lesen, der Inhalt steht nicht im Klartext", async () => {
    const brief = await verpacken(zugaenge["user-1"], inhalt, ["leitung"]);
    expect(JSON.stringify(brief)).not.toContain("Arzttermin");
    expect((await auspacken(zugaenge.leitung, brief)).note).toBe("Arzttermin");
    expect((await auspacken(zugaenge["user-1"], brief)).von).toBe("user-1");
  });

  it("Unbeteiligte können nicht lesen", async () => {
    const brief = await verpacken(zugaenge["user-1"], inhalt, ["leitung"]);
    expect(await auspacken(zugaenge["user-3"], brief)).toBeNull();
  });

  it("gefälschter Absender wird verworfen", async () => {
    const brief = await verpacken(zugaenge["user-2"], inhalt, ["leitung"]);
    expect(await auspacken(zugaenge.leitung, { ...brief, von: "user-1" })).toBeNull();
  });

  it("Zugang öffnet nur mit dem eigenen Schlüssel", async () => {
    const key = Buffer.alloc(32, 7).toString("base64");
    const datei = { format: "kita-zugang-1", repo: "a/b", pub: {}, users: { "user-1": await zugangPacken(key, { token: "t", privat: {} }) } };
    expect((await zugangOeffnen(datei, "user-1", key)).token).toBe("t");
    expect(await zugangOeffnen(datei, "user-1", Buffer.alloc(32, 8).toString("base64"))).toBeNull();
    expect(await zugangOeffnen(datei, "user-2", key)).toBeNull();
  });
});

describe("Status eines Antrags", () => {
  const tausch = { art: "a", id: "1", von: "user-1", userId: "user-1", type: "diensttausch", colleagueId: "user-2", createdAt: "2026-12-01" };
  const ja = { art: "z", id: "1", von: "user-2", zugestimmt: true };
  const nein = { ...ja, zugestimmt: false };
  const ok = { art: "e", id: "1", von: "leitung", status: "genehmigt", am: "2026-12-02" };
  const status = (...n) => antraegeAus(n)[0]?.status;

  it("wartet auf Kollegin, dann auf Leitung, dann entschieden", () => {
    expect(status(tausch)).toBe("ausstehend-kollegin");
    expect(status(tausch, ja)).toBe("ausstehend");
    expect(status(tausch, ja, ok)).toBe("genehmigt");
    expect(status(tausch, nein)).toBe("abgelehnt");
  });

  it("Zustimmung nur von der Tauschpartnerin, Entscheidung nur von der Leitung", () => {
    expect(status(tausch, { ...ja, von: "user-3" })).toBe("ausstehend-kollegin");
    expect(status(tausch, ja, { ...ok, von: "user-1" })).toBe("ausstehend");
  });

  it("niemand kann im Namen anderer beantragen", () => {
    expect(antraegeAus([{ ...tausch, von: "user-3" }])).toEqual([]);
  });
});
