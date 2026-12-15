// src/gelesen.js
// Welche Mitteilungen sind für diese Person neu? (rote Zahl bei „Infos“)
// und ab wann gehören sie ins Archiv.

const ARCHIVE_DAYS = 30;
const key = (userId) => `kita-gelesen-${userId}`;

// Ändert sich der Text (z. B. anderer Kommentar), gilt die Mitteilung wieder als neu
const signatur = (n) => `${n.id}|${n.title}|${n.body}`;

const tag = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Termine aus dem Dienstplan (id „wp-…“) bleiben bis zu ihrem Datum aktuell,
 * Kommentare („wp-k-…“) bis zum Ende ihrer Woche. Alles andere 30 Tage.
 */
export function isArchived(notif, now = new Date()) {
  const id = String(notif.id);
  if (id.startsWith("wp-") && notif.datum) {
    const ende = new Date(notif.datum + "T12:00:00");
    if (id.startsWith("wp-k-")) ende.setDate(ende.getDate() + 6);
    return tag(now) > tag(ende);
  }
  return (now.getTime() - new Date(notif.createdAt).getTime()) / 86400000 > ARCHIVE_DAYS;
}

/** Nur was an alle, an die eigene Gruppe oder an die Person selbst geht, zählt. */
export function istFuerMich(n, user) {
  return n.targetGroups.some((g) => g === "alle" || g === user.group || g === user.id);
}

function gelesene(userId) {
  if (typeof localStorage === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(key(userId)) ?? "[]"); }
  catch { return []; }
}

// Weggewischte Mitteilungen: nur auf diesem Handy ausgeblendet, bei anderen bleiben sie
const wegKey = (userId) => `kita-weg-${userId}`;

function entfernte(userId) {
  if (typeof localStorage === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(wegKey(userId)) ?? "[]"); }
  catch { return []; }
}

export const istEntfernt = (notif, userId) => entfernte(userId).includes(signatur(notif));

export function entferne(notif, userId) {
  const liste = entfernte(userId).filter((x) => x !== signatur(notif)).concat(signatur(notif));
  localStorage.setItem(wegKey(userId), JSON.stringify(liste.slice(-500)));
}

export function holeZurueck(notif, userId) {
  localStorage.setItem(wegKey(userId), JSON.stringify(entfernte(userId).filter((x) => x !== signatur(notif))));
}

// Anträge, die jemand selbst ins Archiv gelegt hat (nur auf diesem Handy)
const archivKey = (userId) => `kita-antrag-archiv-${userId}`;

export function archivierteAntraege(userId) {
  if (typeof localStorage === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(archivKey(userId)) ?? "[]"); }
  catch { return []; }
}

export function antragArchivieren(id, userId, ja = true) {
  const liste = archivierteAntraege(userId).filter((x) => x !== id);
  localStorage.setItem(archivKey(userId), JSON.stringify(ja ? liste.concat(id).slice(-500) : liste));
}

/** Offene Tauschanfragen und unbestätigtes „Sehr wichtig“ brauchen erst eine Antwort. */
export function darfWeg(n, userId) {
  const offen = n.type === "tausch" || (n.priority ?? n.type) === "sehrwichtig";
  return !offen || n.confirmedBy.includes(userId);
}

export function ungelesen(notifications, user, now = new Date()) {
  const gesehen = new Set(gelesene(user.id));
  return (notifications ?? []).filter((n) => {
    if (!istFuerMich(n, user) || isArchived(n, now)) return false;
    if (darfWeg(n, user.id) && istEntfernt(n, user.id)) return false;
    // „Sehr wichtig“ und Tauschanfragen zählen, bis sie beantwortet sind
    if ((n.priority ?? n.type) === "sehrwichtig" || n.type === "tausch") return !n.confirmedBy.includes(user.id);
    return !gesehen.has(signatur(n));
  });
}

export function markiereGelesen(notifications, user) {
  if (typeof localStorage === "undefined") return;
  const alle = new Set(gelesene(user.id));
  for (const n of notifications ?? []) if (istFuerMich(n, user)) alle.add(signatur(n));
  localStorage.setItem(key(user.id), JSON.stringify([...alle].slice(-500)));
}

/**
 * Termine und Kommentare aus dem Dienstplan (id „wp-…“) erscheinen erst ab dem
 * Freitag vor ihrer Woche – auch wenn weit vorausgeplant wird.
 */
export function istSchonFaellig(notif, now = new Date()) {
  if (!String(notif.id).startsWith("wp-") || !notif.datum) return true;
  const montag = new Date(notif.datum + "T12:00:00");
  montag.setDate(montag.getDate() - ((montag.getDay() + 6) % 7));
  const freitagDavor = new Date(montag);
  freitagDavor.setDate(montag.getDate() - 3);
  return tag(now) >= tag(freitagDavor);
}
