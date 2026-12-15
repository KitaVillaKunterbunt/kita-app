// src/screens/team.js
// Screen "Team": Arbeitszeiten der Gruppenkolleginnen pro Tag (nur ansehen).

import { escapeHTML } from "../utils.js";

const SPRINGER = "Springer";
const LEITUNG  = "Leitung";

/** YYYY-MM-DD in lokaler Zeit */
export function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Nächster Werktag in Richtung dir (+1 / -1). dir = 0: Wochenende → Montag. */
export function stepWorkday(date, dir) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + dir);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + (dir || 1));
  return d;
}

/**
 * Welche Gruppen darf die Person sehen?
 * Leitung und Springerin: alle. Sonst: eigene Gruppe. Springer immer dazu.
 */
export function visibleGroups(user, mitarbeiter, seesAll) {
  const all = [...new Set(mitarbeiter.map((m) => m.gruppe))].filter((g) => g && g !== LEITUNG && g !== SPRINGER);
  const own = seesAll || user.group === SPRINGER ? all : all.filter((g) => g === user.group);
  own.sort((a, b) => (b === user.group) - (a === user.group)); // eigene Gruppe zuerst
  return mitarbeiter.some((m) => m.gruppe === SPRINGER) ? [...own, SPRINGER] : own;
}

/** Anzeigetext. Abwesenheitsgründe (Urlaub, krank) werden bewusst nicht genannt. */
export function timeText(shift) {
  if (!shift) return "kein Eintrag";
  if (shift.type === "urlaub" || shift.type === "krank" || shift.type === "abwesend") return "abwesend";
  if (shift.type === "frei") return "frei";
  if (shift.startTime && shift.endTime) return `${shift.startTime} – ${shift.endTime}`;
  return "kein Eintrag";
}

export function renderTeam(container, user, { mitarbeiter, shifts, seesAll }, date = stepWorkday(new Date(), 0)) {
  const dateStr = toDateStr(date);
  const byUser  = new Map(shifts.filter((s) => s.date === dateStr).map((s) => [s.userId, s]));
  const label   = date.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });

  const groups = visibleGroups(user, mitarbeiter, seesAll).map((g) => `
    <div class="card team-group">
      <h2 class="team-group__title">${escapeHTML(g)}</h2>
      ${mitarbeiter.filter((m) => m.gruppe === g).map((m) => `
        <div class="team-row">
          <span>${escapeHTML(m.name)}</span>
          <span class="team-row__time">${escapeHTML(timeText(byUser.get(m.id)))}</span>
        </div>`).join("")}
    </div>`).join("");

  const body = byUser.size === 0
    ? `<p class="team-empty">Für diesen Tag gibt es noch keinen Plan.</p>`
    : groups || `<p class="team-empty">Keine Gruppe gefunden.</p>`;

  container.innerHTML = `
    <div class="team-nav">
      <button class="btn btn--ghost btn--sm" data-step="-1" aria-label="Vorheriger Tag">◀</button>
      <strong>${escapeHTML(label)}</strong>
      <button class="btn btn--ghost btn--sm" data-step="1" aria-label="Nächster Tag">▶</button>
    </div>
    ${dateStr === toDateStr(stepWorkday(new Date(), 0)) ? "" : `<button class="btn btn--ghost btn--sm team-today">Heute</button>`}
    ${body}`;

  container.querySelector(".team-today")?.addEventListener("click", () =>
    renderTeam(container, user, { mitarbeiter, shifts, seesAll }));

  container.querySelectorAll("[data-step]").forEach((btn) => {
    btn.addEventListener("click", () =>
      renderTeam(container, user, { mitarbeiter, shifts, seesAll }, stepWorkday(date, Number(btn.dataset.step))));
  });
}
