// Beta-Bewerbungen von der Website. Absichtlich ohne Anmeldung: begrenzt die Eingaben, gibt nie Gespeichertes zurück.
// Schreibt als Besucher; lesen, ändern und löschen darf nur, wer die App verwaltet (siehe BetaBewerbung.jsonc).
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Eingabe = z.object({ email: z.string().trim().toLowerCase().max(254).email(), wofuer: z.string().trim().max(200).default(""), consent: z.literal(true), website: z.string().max(200).default("") });
const antwort = (d, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public-routes/beta")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        const von = request.headers.get("origin");
        if (von && new URL(von).host !== new URL(request.url).host && !/^https:\/\/ordo-0ca86a07\.base44\.app$/.test(von)) return antwort({ error: "herkunft" }, 403);
        const roh = await request.text();
        if (roh.length > 2000) return antwort({ error: "zu lang" }, 413);
        let e;
        try { e = Eingabe.parse(JSON.parse(roh)); } catch { return antwort({ error: "eingabe" }, 400); }
        if (e.website) return antwort({ status: "gespeichert" }); // Falle für Automaten: nichts speichern
        try { await context.getBase44().entities.BetaBewerbung.create({ email: e.email, wofuer: e.wofuer, einwilligung: true, stand: "neu" }); } catch (x) { return antwort({ error: "speichern" }, x?.status === 429 ? 429 : 500); }
        return antwort({ status: "gespeichert" });
      },
    },
  },
});
