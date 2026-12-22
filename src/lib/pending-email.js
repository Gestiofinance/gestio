import { useSyncExternalStore } from "react";

// L'email en attente de confirmation passe par sessionStorage et non par
// l'URL, pour qu'il ne puisse pas être transmis à un outil de mesure.
const STORAGE_KEY = "gestio_pending_email";

const subscribe = () => () => {};

export function savePendingEmail(email) {
  try {
    sessionStorage.setItem(STORAGE_KEY, email);
  } catch {
    // sessionStorage indisponible — la page s'affiche simplement sans l'email
  }
}

function readPendingEmail() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function usePendingEmail() {
  return useSyncExternalStore(subscribe, readPendingEmail, () => "");
}
