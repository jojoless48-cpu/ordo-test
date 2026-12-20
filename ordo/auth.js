/* ORDO Testversion · Test-Login mit Konto (läuft direkt nach core.js, vor dem Start).
   - Konten liegen NUR in diesem Browser (localStorage „ordo-accounts“), Passwörter nur als gesalzener SHA-256-Hash.
   - Jedes Konto hat eigene Daten: Speicher-Schlüssel KEY + '@' + E-Mail. Verbindungen (Mail, Kalender …) gehören zum Konto.
   - Ohne Konto funktioniert ORDO wie bisher (lokale Daten ohne Namen).
   Richtige App: echte Anmeldung am Server (z. B. Passkey/Passwort + 2. Faktor), Daten verschlüsselt pro Konto. */
'use strict';

var AUTH = { base: KEY, user: null };
function authLoad(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function authAccounts() { return authLoad('ordo-accounts', []); }
function authSetAccounts(a) { try { localStorage.setItem('ordo-accounts', JSON.stringify(a)); } catch (e) {} }
(function () {
  var s = authLoad('ordo-session', null), acc = s && authAccounts().find(function (a) { return a.email === s.email; });
  if (acc) { AUTH.user = acc; KEY = AUTH.base + '@' + acc.email; }
})();
function authHash(pw, salt) {
  if (window.crypto && crypto.subtle) return crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pw)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  return Promise.reject(new Error('Kein sicherer Kontext'));
}
function authStart(email) { try { localStorage.setItem('ordo-session', JSON.stringify({ email: email, at: Date.now() })); } catch (e) {} location.reload(); }
function authLogout() { try { localStorage.removeItem('ordo-session'); } catch (e) {} location.reload(); }

var authEl = document.createElement('div'); authEl.className = 'auth'; authEl.id = 'auth'; authEl.hidden = true; document.body.appendChild(authEl);
function authShow(mode, msg) {
  var reg = mode === 'reg';
  authEl.innerHTML = '<div class="auth-box" role="dialog" aria-modal="true" aria-labelledby="authT"><p class="auth-logo">ordo</p><h2 id="authT">' + (reg ? 'Konto erstellen' : 'Anmelden') + '</h2>' +
    '<p class="muted">Testkonto: liegt nur in diesem Browser. Bitte kein echtes Passwort verwenden.</p>' +
    '<form id="authForm">' + (reg ? '<label class="field">Name<input name="name" autocomplete="name" required></label>' : '') +
    '<label class="field">E-Mail<input name="email" type="email" autocomplete="email" required></label>' +
    '<label class="field">Passwort<input name="pw" type="password" autocomplete="' + (reg ? 'new-password' : 'current-password') + '" minlength="8" required></label>' +
    (reg && !authAccounts().length ? '<label class="tgl"><input type="checkbox" name="take" checked> Bisherige Daten in dieses Konto übernehmen</label>' : '') +
    '<p class="auth-msg" id="authMsg" role="alert">' + esc(msg || '') + '</p><button type="submit" class="btn btn-dark">' + (reg ? 'Konto erstellen' : 'Anmelden') + '</button></form>' +
    '<div class="auth-alt"><button type="button" class="btn btn-ghost btn-s" data-auth="' + (reg ? 'login' : 'reg') + '">' + (reg ? 'Ich habe schon ein Konto' : 'Neues Konto erstellen') + '</button><button type="button" class="btn btn-ghost btn-s" data-auth="skip">Ohne Konto weiter</button></div></div>';
  authEl.hidden = false; authEl.dataset.mode = reg ? 'reg' : 'login';
  setTimeout(function () { var i = authEl.querySelector('input'); if (i) i.focus(); }, 30);
}
authEl.addEventListener('click', function (e) { var b = e.target.closest('[data-auth]'); if (!b) return; var a = b.dataset.auth; if (a === 'skip') authEl.hidden = true; else authShow(a); });
authEl.addEventListener('submit', function (e) {
  e.preventDefault(); var f = e.target, reg = authEl.dataset.mode === 'reg', email = f.email.value.trim().toLowerCase(), pw = f.pw.value, list = authAccounts(), ex = list.find(function (a) { return a.email === email; });
  var fail = function (t) { $('#authMsg').textContent = t; };
  if (pw.length < 8) return fail('Das Passwort braucht mindestens 8 Zeichen.');
  if (reg) {
    if (ex) return fail('Zu dieser E-Mail gibt es schon ein Konto.');
    var salt = Math.random().toString(36).slice(2, 12), take = f.take && f.take.checked;
    authHash(pw, salt).then(function (h) {
      list.push({ email: email, name: f.name.value.trim().slice(0, 60), salt: salt, hash: h, at: isoDay() }); authSetAccounts(list);
      try { if (take) { var old = localStorage.getItem(AUTH.base); if (old) localStorage.setItem(AUTH.base + '@' + email, old); } } catch (er) {}
      authStart(email);
    }).catch(function () { fail('Dieser Browser kann hier keine Passwörter prüfen.'); });
    return;
  }
  if (!ex) return fail('E-Mail oder Passwort stimmt nicht.');
  authHash(pw, ex.salt).then(function (h) { if (h !== ex.hash) return fail('E-Mail oder Passwort stimmt nicht.'); authStart(email); }).catch(function () { fail('Dieser Browser kann hier keine Passwörter prüfen.'); });
});
function authDelete() {
  if (!AUTH.user) return;
  confirmDlg('Konto löschen?', 'Das Testkonto ' + AUTH.user.email + ' und alle seine Daten in diesem Browser werden gelöscht. Das lässt sich nicht rückgängig machen.', 'Konto löschen').then(function (ok) {
    if (!ok) return; authSetAccounts(authAccounts().filter(function (a) { return a.email !== AUTH.user.email; }));
    try { localStorage.removeItem(KEY); } catch (e) {} authLogout();
  });
}
/* Menü „Ich“: Konto oben */
(function () {
  var m = $('#meMenu'); if (!m) return;
  m.insertAdjacentHTML('afterbegin', AUTH.user
    ? '<div class="auth-me"><b>' + esc(AUTH.user.name || AUTH.user.email) + '</b><small>' + esc(AUTH.user.email) + ' · Testkonto</small></div><button type="button" data-authm="out">Abmelden</button><button type="button" data-authm="del">Konto löschen …</button><hr>'
    : '<button type="button" data-authm="in">Anmelden oder Konto erstellen</button><hr>');
  m.addEventListener('click', function (e) { var b = e.target.closest('[data-authm]'); if (!b) return; e.stopPropagation(); m.hidden = true; var a = b.dataset.authm; if (a === 'out') authLogout(); else if (a === 'del') authDelete(); else authShow(authAccounts().length ? 'login' : 'reg'); }, true);
})();
/* Start: gibt es Konten, aber keine Sitzung, erscheint die Anmeldung (überspringbar) */
if (!AUTH.user && authAccounts().length) document.addEventListener('DOMContentLoaded', function () { authShow('login'); });
if (!AUTH.user && authAccounts().length && document.readyState !== 'loading') setTimeout(function () { authShow('login'); }, 0);
