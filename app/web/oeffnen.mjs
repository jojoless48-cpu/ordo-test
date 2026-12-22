// Für starten.bat: wartet, bis ORDO antwortet, und öffnet dann den Browser
import { exec } from 'node:child_process';
const u = 'http://127.0.0.1:8780/', open = process.platform === 'win32' ? `start "" "${u}"` : process.platform === 'darwin' ? `open "${u}"` : `xdg-open "${u}"`;
for (let i = 0; i < 60; i++) { if (await fetch(u + 'api/health').then((r) => r.ok, () => false)) { exec(open); break; } await new Promise((r) => setTimeout(r, 1000)); }
