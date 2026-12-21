/* Nur für den Browser-Test der Anrufe: stellt Client und Anruf-Klassen bereit */
import { OrdoClient } from '../client/src/client.js';
import { OrdoCall, CallRouter } from '../client/src/call.js';
(window as unknown as { H: unknown }).H = { OrdoClient, OrdoCall, CallRouter };
