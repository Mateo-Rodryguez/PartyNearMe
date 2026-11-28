/**
 * Text the server writes for people: push notifications and error messages.
 * Everything else the apps show is translated in the apps themselves.
 *
 * To add a language: add its code to LOCALES and a dictionary below with every
 * key of `en`; the type checker lists anything missing. Error messages are
 * looked up by their English text, so throwing code stays in plain English.
 */
export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

/**
 * The best supported language for a BCP 47 tag ("es-EC") or an Accept-Language
 * header ("es-419,es;q=0.9,en;q=0.8"). English when nothing matches.
 */
export function pickLocale(input: string | null | undefined): Locale {
  if (!input) return "en";
  const tags = input
    .split(",")
    .map((part, i) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { tag: tag.trim().toLowerCase(), q: q ? Number(q.slice(2)) || 0 : 1, i };
    })
    .filter((t) => t.tag && t.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  for (const { tag } of tags) {
    const base = tag.split(/[-_]/)[0];
    const hit = LOCALES.find((l) => l === base);
    if (hit) return hit;
  }
  return "en";
}

type Vars = Record<string, string | number>;

/** Push notification text. `{name}` style placeholders are filled by `push()`. */
const pushText = {
  en: {
    someone: "Someone",
    rsvp_going: "{name} is going",
    rsvp_requested: "{name} asked to come",
    approved: "You're on the guest list. The venue is on the party's page.",
    starts_in_minutes: "Starts in {minutes} min",
    starts_in_hours: "Starts in about {hours} h",
    starts_in_minutes_at: "Starts in {minutes} min at {venue}",
    starts_in_hours_at: "Starts in about {hours} h at {venue}",
    still_thinking: "Still thinking about it? {starts}",
    cancelled: "This party has been cancelled",
    commented: "{name} commented",
    tagged_title: "{name} tagged you",
    tagged_body: "in a photo",
    feedback_shipped_title: "You asked, we built it",
    feedback_shipped_body: "What you asked for is in Meetbry now: “{idea}”",
    founding_title: "You're a founding member",
    founding_body: "Thanks for helping shape Meetbry. Your badge is on your profile now.",
  },
  es: {
    someone: "Alguien",
    rsvp_going: "{name} va a ir",
    rsvp_requested: "{name} pidió ir",
    approved: "Estás en la lista de invitados. El lugar está en la página de la fiesta.",
    starts_in_minutes: "Empieza en {minutes} min",
    starts_in_hours: "Empieza en unas {hours} h",
    starts_in_minutes_at: "Empieza en {minutes} min en {venue}",
    starts_in_hours_at: "Empieza en unas {hours} h en {venue}",
    still_thinking: "¿Todavía lo estás pensando? {starts}",
    cancelled: "Esta fiesta se canceló",
    commented: "{name} comentó",
    tagged_title: "{name} te etiquetó",
    tagged_body: "en una foto",
    feedback_shipped_title: "Lo pediste, lo hicimos",
    feedback_shipped_body: "Lo que pediste ya está en Meetbry: “{idea}”",
    founding_title: "Eres miembro fundador",
    founding_body: "Gracias por ayudar a darle forma a Meetbry. Tu insignia ya está en tu perfil.",
  },
} satisfies Record<Locale, Record<string, string>>;

export type PushKey = keyof (typeof pushText)["en"];

export function push(locale: Locale, key: PushKey, vars: Vars = {}): string {
  return fill(pushText[locale][key] ?? pushText.en[key], vars);
}

/**
 * Error messages the apps may show, keyed by the English text the routes throw.
 * Messages missing here are sent in English.
 */
const errorText: Record<Exclude<Locale, "en">, Record<string, string>> = {
  es: {
    "Post not found": "No encontramos la publicación",
    "Event not found": "No encontramos la fiesta",
    "User not found": "No encontramos a esa persona",
    "Profile not found": "No encontramos el perfil",
    "Conversation not found": "No encontramos la conversación",
    "Comment not found": "No encontramos el comentario",
    "Message not found": "No encontramos el mensaje",
    "Photo not found or already used": "No encontramos la foto, o ya se usó",
    "Not found, or already in that state": "No se encontró, o ya está así",
    "Not found": "No se encontró",
    "No request from them": "Esa persona no envió ninguna solicitud",
    "Moderators only": "Solo para moderadores",
    "Photo uploads are not configured yet": "Todavía no se pueden subir fotos",
    "This feed has expired, refresh it": "Este feed caducó, actualízalo",
    "This event is not open for RSVPs": "Esta fiesta no acepta confirmaciones",
    "That username is taken. Try another one.": "Ese nombre de usuario ya está en uso. Prueba con otro.",
    "Write a few words first": "Escribe algo primero",
    "Use Delete account to delete your own account": "Usa Eliminar cuenta para borrar tu propia cuenta",
    "That's you": "Esa persona eres tú",
    "Cannot do that to yourself": "No puedes hacerte eso a ti mismo",
    "Pick a score from 0 to 10": "Elige una puntuación del 0 al 10",
    "ends_at must be after starts_at and within 7 days": "La fiesta debe terminar después de empezar, y dentro de 7 días",
    "starts_at is in the past": "La hora de inicio ya pasó",
    "You've uploaded a lot of photos. Try again later.": "Subiste muchas fotos. Inténtalo más tarde.",
    "You've posted a lot recently. Try again later.": "Publicaste mucho últimamente. Inténtalo más tarde.",
    "You've created a lot of parties today. Try again tomorrow.": "Creaste muchas fiestas hoy. Inténtalo mañana.",
    "You're sending messages too fast. Wait a moment and try again.": "Estás enviando mensajes muy rápido. Espera un momento e inténtalo de nuevo.",
    "You're commenting a lot. Take a break and try again later.": "Estás comentando mucho. Tómate un descanso e inténtalo más tarde.",
    "You've sent a lot of reports today. Try again tomorrow.": "Enviaste muchos reportes hoy. Inténtalo mañana.",
    "Thanks, we've got a lot from you today. Send more tomorrow.": "Gracias, hoy ya recibimos mucho de ti. Envía más mañana.",
    "Already exists": "Ya existe",
    "Refers to something that does not exist": "Hace referencia a algo que no existe",
    "Invalid value": "Valor no válido",
    "Not allowed": "No permitido",
    "Request is invalid": "La solicitud no es válida",
    "Something went wrong": "Algo salió mal",
    "They're not on the guest list": "Esa persona no está en la lista de invitados",
    "Check-in opens two hours before the party": "El registro de llegada se abre dos horas antes de la fiesta",
    "You're the host": "Tú eres quien organiza",
    "This party isn't on": "Esta fiesta no está activa",
    "Say you're going first": "Primero confirma que vas",
    "You can check in while the party is on": "Puedes registrar tu llegada mientras la fiesta está en curso",
    "You need to be at the party to check in": "Tienes que estar en la fiesta para registrar tu llegada",
  },
};

/** The error message in the given language, or as written when there's no translation. */
export function errorMessage(locale: Locale, message: string): string {
  return locale === "en" ? message : (errorText[locale][message] ?? message);
}

function fill(text: string, vars: Vars): string {
  return text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));
}

/** For tests: every language has every push key. */
export const pushKeys = (locale: Locale) => Object.keys(pushText[locale]);
