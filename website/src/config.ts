/** Adresse, die Newsletter-Anmeldungen annimmt. Relativ = gleicher Host wie die Seite (nötig für connect-src 'self'). */
export const NEWSLETTER_URL: string = import.meta.env.VITE_NEWSLETTER_URL ?? './api/newsletter';
/** Woran der Server erkennt, woher die Anmeldung kommt. */
export const NEWSLETTER_SOURCE = 'website';
/** Nach so vielen Millisekunden ohne Antwort gilt das Senden als gescheitert. */
export const NEWSLETTER_TIMEOUT = 15000;
