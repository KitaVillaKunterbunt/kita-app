import { setPlanData, getNotifications } from "../src/data/api.js";

const plan = {
  monat: 12, jahr: 2026, mitarbeiter: [], wochen: [],
  infos: [{ id: "wp-k-2026-11-30-user-6", datum: "2026-11-30", erstelltAm: "2026-12-03T10:00:00Z",
    titel: "Für Julia (KW 49)", text: "Test", zielgruppen: ["user-6"], prioritaet: "normal" }],
};

describe("Persönliche Info aus dem Dienstplan", () => {
  beforeAll(() => setPlanData(plan));
  afterAll(() => setPlanData(null));

  test("nur die Person selbst sieht sie", async () => {
    expect(await getNotifications("Mäuse (U3)", "Erzieherin", "user-6")).toHaveLength(1);
    expect(await getNotifications("Mäuse (U3)", "Erzieherin", "user-5")).toHaveLength(0);
  });
  test("die Leitung sieht sie auch", async () => {
    expect(await getNotifications("Leitung", "Leitung", "user-20")).toHaveLength(1);
  });
});
