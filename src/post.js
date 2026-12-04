// src/post.js
// Verschlüsseltes „Postfach“ für Anträge (eigenes privates GitHub-Repo).
// Jede Nachricht ist für ihre Empfänger verschlüsselt (RSA-OAEP + AES-GCM) und vom
// Absender unterschrieben (ECDSA). Dieselbe Datei steckt auch im Leitungstool.

export const POST_REPO = "kitavillakunterbunt/kita-antraege";
export const ZUGANG_DATEI = "app-zugang.json";
const ORDNER = "post";
const RSA = { name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
const EC = { name: "ECDSA", namedCurve: "P-256" };
const SIGN = { name: "ECDSA", hash: "SHA-256" };

const zu64 = (b) => { let s = ""; const u = new Uint8Array(b); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
const von64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0));
const text = (s) => new TextEncoder().encode(s);
const klar = (b) => new TextDecoder().decode(b);

export async function neueSchluessel() {
  const e = await crypto.subtle.generateKey(RSA, true, ["encrypt", "decrypt"]);
  const s = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]);
  const jwk = (k) => crypto.subtle.exportKey("jwk", k);
  return {
    oeffentlich: { enc: await jwk(e.publicKey), sig: await jwk(s.publicKey) },
    privat: { enc: await jwk(e.privateKey), sig: await jwk(s.privateKey) },
  };
}

async function aes(art, roh, iv, daten) {
  const k = await crypto.subtle.importKey("raw", roh, "AES-GCM", false, [art]);
  return crypto.subtle[art]({ name: "AES-GCM", iv }, k, daten);
}

/** Zugangsdaten einer Person mit ihrem PIN-Schlüssel (32 Byte, base64) verschließen. */
export async function zugangPacken(schluessel64, inhalt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: zu64(iv), ct: zu64(await aes("encrypt", von64(schluessel64), iv, text(JSON.stringify(inhalt)))) };
}

/** Eigenen Zugang aus app-zugang.json öffnen; null, wenn es nicht passt. */
export async function zugangOeffnen(datei, userId, schluessel64) {
  const box = datei?.format === "kita-zugang-1" ? datei.users?.[userId] : null;
  if (!box || !schluessel64) return null;
  try {
    const inhalt = JSON.parse(klar(await aes("decrypt", von64(schluessel64), von64(box.iv), von64(box.ct))));
    return { ich: userId, repo: datei.repo, pub: datei.pub, token: inhalt.token, privat: inhalt.privat };
  } catch {
    return null;
  }
}

/** Nachricht verschlüsseln und unterschreiben. zugang: { ich, pub, privat } */
export async function verpacken(zugang, inhalt, empfaenger) {
  const roh = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = zu64(await aes("encrypt", roh, iv, text(JSON.stringify(inhalt))));
  const an = {};
  for (const id of new Set([...empfaenger, zugang.ich])) {
    if (!zugang.pub[id]) throw new Error(`Für ${id} gibt es noch keinen Zugang.`);
    const k = await crypto.subtle.importKey("jwk", zugang.pub[id].enc, RSA, false, ["encrypt"]);
    an[id] = zu64(await crypto.subtle.encrypt({ name: "RSA-OAEP" }, k, roh));
  }
  const sk = await crypto.subtle.importKey("jwk", zugang.privat.sig, EC, false, ["sign"]);
  const sig = zu64(await crypto.subtle.sign(SIGN, sk, text(`${zugang.ich}|${zu64(iv)}|${ct}`)));
  return { von: zugang.ich, iv: zu64(iv), ct, an, sig };
}

/** Öffnet eine Nachricht für mich – nur wenn die Unterschrift des Absenders stimmt. */
export async function auspacken(zugang, brief) {
  try {
    const absender = zugang.pub[brief.von];
    if (!absender || !brief.an?.[zugang.ich]) return null;
    const vk = await crypto.subtle.importKey("jwk", absender.sig, EC, false, ["verify"]);
    if (!(await crypto.subtle.verify(SIGN, vk, von64(brief.sig), text(`${brief.von}|${brief.iv}|${brief.ct}`)))) return null;
    const pk = await crypto.subtle.importKey("jwk", zugang.privat.enc, RSA, false, ["decrypt"]);
    const roh = await crypto.subtle.decrypt({ name: "RSA-OAEP" }, pk, von64(brief.an[zugang.ich]));
    return { ...JSON.parse(klar(await aes("decrypt", roh, von64(brief.iv), von64(brief.ct)))), von: brief.von };
  } catch {
    return null;
  }
}

function gh(zugang, pfad, optionen = {}) {
  return fetch(`https://api.github.com/repos/${zugang.repo}/contents/${pfad}`, {
    cache: "no-store", ...optionen,
    headers: { Authorization: `Bearer ${zugang.token}`, Accept: "application/vnd.github+json" },
  });
}

const dateiname = (art, id, ich) => `${ORDNER}/${art}-${id}${art === "z" ? `-${ich}` : ""}.json`;

/** art: "a" Antrag, "z" Antwort der Tauschpartnerin, "e" Entscheidung der Leitung */
export async function senden(zugang, art, id, inhalt, empfaenger) {
  const pfad = dateiname(art, id, zugang.ich);
  const brief = await verpacken(zugang, { ...inhalt, art, id }, empfaenger);
  const alt = await gh(zugang, pfad);
  const body = { message: "Postfach", content: zu64(text(JSON.stringify(brief))) };
  if (alt.ok) body.sha = (await alt.json()).sha;
  const res = await gh(zugang, pfad, { method: "PUT", body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Senden fehlgeschlagen (Fehler ${res.status})`);
}

export async function loeschen(zugang, art, id) {
  const pfad = dateiname(art, id, zugang.ich);
  const alt = await gh(zugang, pfad);
  if (alt.status === 404) return;
  if (!alt.ok) throw new Error(`Löschen fehlgeschlagen (Fehler ${alt.status})`);
  const res = await gh(zugang, pfad, { method: "DELETE", body: JSON.stringify({ message: "Postfach", sha: (await alt.json()).sha }) });
  if (!res.ok) throw new Error(`Löschen fehlgeschlagen (Fehler ${res.status})`);
}

/**
 * Alle Nachrichten, die ich lesen darf. `merken` ist ein Objekt { sha: Inhalt }, damit
 * bereits bekannte Dateien nicht noch einmal geladen werden.
 */
export async function abholen(zugang, merken = {}) {
  const res = await gh(zugang, ORDNER);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Postfach nicht erreichbar (Fehler ${res.status})`);
  const out = [];
  for (const f of await res.json()) {
    if (!(f.sha in merken)) {
      const d = await gh(zugang, `${ORDNER}/${f.name}`);
      if (!d.ok) continue;
      let brief;
      try { brief = JSON.parse(klar(von64((await d.json()).content))); } catch { continue; }
      merken[f.sha] = await auspacken(zugang, brief);
    }
    const n = merken[f.sha];
    // Dateiname muss zum Inhalt passen (sonst könnte jemand eine alte Nachricht kopieren)
    if (n && f.name === dateiname(n.art, n.id, n.von).slice(ORDNER.length + 1)) out.push(n);
  }
  return out;
}

/** Aus den Nachrichten die Anträge mit ihrem aktuellen Stand bauen. */
export function antraegeAus(nachrichten) {
  const wahr = (art) => nachrichten.filter((n) => n.art === art);
  return wahr("a")
    .filter((a) => a.userId === a.von)
    .map((a) => {
      const tausch = a.type === "diensttausch";
      const antwort = tausch ? wahr("z").find((z) => z.id === a.id && z.von === a.colleagueId) : null;
      const e = wahr("e").find((x) => x.id === a.id && x.von === "leitung");
      const colleagueStatus = tausch ? (antwort ? (antwort.zugestimmt ? "zugestimmt" : "abgelehnt") : "ausstehend") : null;
      let status = tausch && !antwort ? "ausstehend-kollegin" : "ausstehend";
      if (colleagueStatus === "abgelehnt") status = "abgelehnt";
      if (e) status = e.status;
      const { art, von, ...rest } = a;
      return { ...rest, status, colleagueStatus, reviewNote: e?.notiz ?? null, reviewedAt: e?.am ?? null };
    })
    .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
}
