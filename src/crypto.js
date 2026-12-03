// src/crypto.js
// Entschlüsselt die Plan-Dateien (Format "kita-enc-1") direkt auf dem Gerät.
// PIN -> PBKDF2 -> persönlicher Schlüssel -> öffnet den Datenschlüssel der Datei.

export const ENC_FORMAT = "kita-enc-1";
export const ITERATIONS = 600000;
const LS_KEY = "kita-key";
const LS_USER = "kita-user-id";

const b64ToBytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const bytesToB64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));

export const isEncrypted = (plan) => plan?.format === ENC_FORMAT;

export async function deriveKey(pin, saltB64) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: b64ToBytes(saltB64), iterations: ITERATIONS }, base, 256);
  return bytesToB64(bits);
}

async function aesDecrypt(rawKey, box) {
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["decrypt"]);
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(box.iv) }, key, b64ToBytes(box.ct));
}

/** Gibt den Klartext-Plan zurück oder null, wenn der Schlüssel nicht passt. */
export async function openPlan(file, userId, keyB64) {
  const entry = file.keys?.[userId];
  if (!entry || !keyB64) return null;
  try {
    const dataKey = await aesDecrypt(b64ToBytes(keyB64), entry);
    const plain = await aesDecrypt(dataKey, file.data);
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    return null;
  }
}

export async function openStored(file) {
  return openPlan(file, localStorage.getItem(LS_USER), localStorage.getItem(LS_KEY));
}

/** Prüft Nummer + PIN gegen die Dateien. Bei Erfolg wird das Gerät angemeldet. */
export async function login(files, number, pin) {
  const userId = `user-${String(number).trim()}`;
  const digits = String(pin).replace(/\s/g, "");
  const derived = new Map(); // je Salt nur einmal rechnen
  for (const file of files) {
    const salt = file.keys?.[userId]?.salt;
    if (!salt) continue;
    if (!derived.has(salt)) derived.set(salt, await deriveKey(digits, salt));
    if (await openPlan(file, userId, derived.get(salt))) {
      localStorage.setItem(LS_USER, userId);
      localStorage.setItem(LS_KEY, derived.get(salt));
      return true;
    }
  }
  return false;
}

export function forgetKey() {
  localStorage.removeItem(LS_KEY);
}

async function openAll(files) {
  return (await Promise.all(files.map(openStored))).filter(Boolean);
}

function askLogin(files) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "pin-login-overlay";
    overlay.innerHTML = `<form class="pin-login-card">
      <div class="pin-login-icon">🔑</div>
      <h1 class="pin-login-title">Kita-App</h1>
      <p class="pin-login-sub">Mitarbeiternummer und 12-stellige PIN von deinem Zettel</p>
      <input class="pin-login-input" name="nr" type="text" inputmode="numeric" placeholder="Nummer" autocomplete="username" required>
      <input class="pin-login-input" name="pin" type="password" inputmode="numeric" placeholder="PIN" autocomplete="current-password" style="margin-top:var(--sp-sm)" required>
      <p class="pin-login-error" hidden></p>
      <button class="btn btn--primary btn--lg pin-login-btn" type="submit">Anmelden</button>
    </form>`;
    document.body.appendChild(overlay);
    const form = overlay.querySelector("form");
    const error = overlay.querySelector(".pin-login-error");
    const button = overlay.querySelector("button");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      button.disabled = true;
      error.hidden = true;
      if (await login(files, form.nr.value, form.pin.value)) {
        overlay.remove();
        resolve();
      } else {
        error.textContent = "Nummer oder PIN stimmt nicht.";
        error.hidden = false;
        button.disabled = false;
      }
    });
  });
}

/** Öffnet alle Dateien; fragt nach der Anmeldung, falls nötig. */
export async function unlockPlans(files) {
  let plans = localStorage.getItem(LS_USER) ? await openAll(files) : [];
  if (plans.length === 0) {
    document.getElementById("loading-overlay")?.classList.add("hidden");
    await askLogin(files);
    plans = await openAll(files);
  }
  return plans;
}
