// Pixel Meta (Facebook / Instagram Ads).
// Sans NEXT_PUBLIC_META_PIXEL_ID, rien n'est chargé ni envoyé.
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;
const SCRIPT_SRC = "https://connect.facebook.net/fr_FR/fbevents.js";

// Pages publiques uniquement : jamais l'espace client ni l'admin.
const TRACKED_PATHS = ["/", "/inscription", "/login", "/onboarding"];

const NEW_ACCOUNT_WINDOW_MS = 60 * 60 * 1000;

let initialized = false;

function ensurePixel() {
  if (!PIXEL_ID || typeof window === "undefined") return false;
  if (initialized) return true;

  if (!window.fbq) {
    const fbq = function (...args) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    };
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq = fbq;

    const script = document.createElement("script");
    script.async = true;
    script.src = SCRIPT_SRC;
    document.head.appendChild(script);
  }

  // Pas de collecte automatique (clics, navigation interne) : sinon le pixel
  // resterait actif une fois l'utilisateur entré dans son tableau de bord.
  window.fbq.disablePushState = true;
  window.fbq("set", "autoConfig", false, PIXEL_ID);
  window.fbq("init", PIXEL_ID);
  initialized = true;
  return true;
}

export function trackPageView(pathname) {
  if (!TRACKED_PATHS.includes(pathname) || !ensurePixel()) return;
  window.fbq("track", "PageView");
}

function trackRegistration(method) {
  if (!ensurePixel()) return;
  window.fbq("track", "CompleteRegistration", { content_name: method });
}

// Supabase ne renvoie pas d'erreur si l'email existe déjà : il renvoie un
// utilisateur sans identité, qui ne doit pas compter comme une inscription.
export function trackEmailSignup(user) {
  if (!user?.identities?.length) return;
  trackRegistration("email");
}

// Un compte Google n'est créé qu'au retour de Google, donc à l'onboarding.
// Les comptes email y passent aussi mais ont déjà été comptés à l'inscription.
export function trackGoogleSignup(user) {
  if (user?.app_metadata?.provider !== "google") return;
  if (Date.now() - new Date(user.created_at).getTime() > NEW_ACCOUNT_WINDOW_MS) return;

  const key = `gestio_signup_tracked_${user.id}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch {
    // localStorage indisponible (navigation privée...) — on compte quand même
  }
  trackRegistration("google");
}
