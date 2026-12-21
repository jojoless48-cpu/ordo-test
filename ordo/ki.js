/* ORDO Testversion · KI, die die App selbst anpasst (gleicher Kern wie die echte App: ordo/ki-core.js aus app/ai).
   - Ein Satz wie „In meinen Kontakten will ich einen Filter für Kontakte von der Messe Brüssel“ wird zu einer geprüften Aktion.
   - Jede Aktion läuft durch die Grundsätze: ok → ausführen (Rückgängig möglich), leichter Verstoß → Hinweis + Bestätigung,
     schwerer Verstoß → „nicht möglich“ mit Begründung.
   - Was die KI ändert, liegt in S.cfg: eigene Kontakt-Filter, Stimme, Automationen, Ansichten.
   - Ohne KI-Modell versteht die Regel-KI häufige Sätze. Mit eigenem KI-Server (OpenAI-kompatible Schnittstelle, z. B. llama.cpp,
     vLLM, Ollama) versteht sie freie Sätze. Kein Anbieter ist fest eingebaut. */
'use strict';
function kiCfg() { return S.cfg || (S.cfg = {}); }
var KI_HERE = ['contacts_add_filter', 'contacts_remove_filter', 'voice_set', 'automation_create', 'automation_toggle', 'setting_set'];

/* ---------------- Satz → Vorschläge → Grundsätze → Ausführen ---------------- */
/* Vor der Tippfehler-Korrektur einhaken: sonst würde z. B. „Wenn“ zu „wann“ */
var aiOneKi0 = aiOne;
aiOne = function (raw) { if (kiManageCmd(norm(raw)) || kiTry(String(raw))) return; aiOneKi0(raw); };
function kiManageCmd(q) {
  if (/^(automationen|meine automationen|ki|ki-einstellungen|ki einstellungen|was kann die ki ändern|grundsätze)$/.test(q)) { kiManage(); return true; }
  return false;
}
function kiTry(raw) {
  if (!window.OrdoKI) return false;
  var calls = OrdoKI.ruleCalls(raw).filter(function (c) { return KI_HERE.indexOf(c.name) >= 0 && (c.name !== 'setting_set' || ['encryption', 'gate', 'twofactor', 'telemetry', 'sharing_default'].indexOf(c.args.key) >= 0); });
  if (!calls.length) return false;
  kiRun(OrdoKI.validate(calls, S), raw); return true;
}
var aiLateKi0 = aiLate;
aiLate = function (raw, q) {
  if (aiLateKi0(raw, q)) return true;
  var k = kiCfg().ki; if (!k || !k.url || !window.OrdoKI) return false;
  toast('Ich frage dein KI-Modell …');
  OrdoKI.plan(new OrdoKI.OpenAICompatibleEngine(k.url, k.model || 'ordo'), raw, S).then(function (r) {
    if (r.proposals.length) kiRun(r.proposals, raw); else toast(r.text || 'Dazu habe ich keine passende Aktion.');
  }).catch(function (e) { toast('KI-Server nicht erreichbar: ' + e.message); });
  return true;
};
function kiRun(props, raw) {
  var block = props.filter(function (p) { return p.verdict.level === 'block'; }), warn = props.filter(function (p) { return p.verdict.level === 'warn'; }), ok = props.filter(function (p) { return p.verdict.level === 'ok'; });
  if (block.length && !ok.length && !warn.length) { addLog('ORDO-KI', 'Abgelehnt: ' + raw, false); dialog('Das ist nicht möglich', block.map(kiRow).join(''), [{ label: 'Verstanden', value: null, dark: true }]); return; }
  if (warn.length || block.length) {
    dialog(warn.length ? 'Kurzer Hinweis' : 'Teilweise nicht möglich', props.map(kiRow).join(''), [{ label: 'Abbrechen', value: null }, { label: warn.length ? 'Trotzdem ausführen' : 'Den Rest ausführen', value: 1, dark: true }]).then(function (r) { if (r) kiDo(props, true); });
    return;
  }
  kiDo(props, false);
}
function kiRow(p) {
  var lv = { ok: 'Wird ausgeführt', warn: 'Hinweis', block: 'Nicht möglich' }[p.verdict.level];
  return '<div class="ki-row ki-' + p.verdict.level + '"><b>' + esc(p.title) + '</b><span class="ki-lv">' + lv + '</span>' + (p.verdict.reasons.length ? '<p class="muted">' + esc(p.verdict.reasons.join(' ')) + '</p>' : '') + '</div>';
}
function kiDo(props, confirmWarn) {
  var x = OrdoKI.execute(S, props, confirmWarn);
  if (!x.done.length) return;
  kiApplyCfg(); save(); kiRefresh();
  toast(x.done.join(' ') + (x.skipped.length ? ' Nicht ausgeführt: ' + x.skipped.join(', ') + '.' : ''), { act: undo });
}
function kiRefresh() { if (panelKind === 'contacts') renderPanel(); if (typeof rerenderApps === 'function') rerenderApps(); }
function kiApplyCfg() {
  var v = kiCfg().views || {};
  ['kontakte', 'mail', 'kalender', 'aufgaben', 'notizen', 'dateien', 'nachrichten', 'telefon'].forEach(function (a) { ['kompakt', 'luftig'].forEach(function (d) { document.body.classList.toggle('dens-' + a + '-' + d, !!(v[a] && v[a].density === d)); }); });
}

/* ---------------- Eigene Kontakt-Filter ---------------- */
function kiVal(c, f) { var v = c[f]; if (f === 'tags') return (v || []).join(' '); if (f === 'vip') return v ? 'ja' : 'nein'; return v == null ? '' : String(v); }
function kiMatch(c, r) {
  var v = norm(kiVal(c, r.field)), w = norm(r.value || '');
  switch (r.op) {
    case 'ist': return v === w;
    case 'enthält': return v.indexOf(w) >= 0;
    case 'nicht': return v.indexOf(w) < 0;
    case 'vor': return v && v < w;
    case 'nach': return v && v > w;
    case 'leer': return !v;
    case 'nicht_leer': return !!v;
  }
  return true;
}
function kiFilterById(id) { return (kiCfg().contactFilters || []).find(function (f) { return f.id === id; }); }
var contactListKi0 = contactList;
contactList = function (f) {
  var list = contactListKi0(f), cf = f && f.custom && kiFilterById(f.custom);
  return cf ? list.filter(function (c) { return cf.rules.every(function (r) { return kiMatch(c, r); }); }) : list;
};
var contactSrcFilterKi0 = typeof contactSrcFilter === 'function' ? contactSrcFilter : function () { return ''; };
contactSrcFilter = function () {
  var l = kiCfg().contactFilters || [];
  if (cFilter.custom && !kiFilterById(cFilter.custom)) cFilter.custom = '';
  return contactSrcFilterKi0() + (l.length ? '<div class="chips ki-chips" aria-label="Eigene Filter">' + l.map(function (f) {
    return '<span class="chip ki-chip' + (cFilter.custom === f.id ? ' is-on' : '') + '"><button type="button" data-ccustom="' + f.id + '" title="' + esc(f.rules.map(kiRuleText).join(' und ')) + '">' + esc(f.name) + '</button><button type="button" class="ki-x" data-cdel="' + f.id + '" aria-label="Filter „' + esc(f.name) + '“ entfernen">×</button></span>';
  }).join('') + '</div>' : '');
};
function kiRuleText(r) { var F = { name: 'Name', firm: 'Firma', role: 'Rolle', branch: 'Branche', kind: 'Art', event: 'Ereignis', where: 'Ort', email: 'E-Mail', phone: 'Telefon', tags: 'Schlagwort', date: 'Hinzugefügt', last: 'Letzter Kontakt', vip: 'Wichtig' }; return (F[r.field] || r.field) + ' ' + r.op.replace('_', ' ') + (r.value ? ' „' + r.value + '“' : ''); }
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-ccustom]');
  if (b) { e.stopPropagation(); var id = b.getAttribute('data-ccustom'); cFilter.custom = cFilter.custom === id ? '' : id; kiRefresh(); return; }
  b = e.target.closest('[data-cdel]');
  if (b) { e.stopPropagation(); var f = kiFilterById(b.getAttribute('data-cdel')); if (!f) return; kiRun(OrdoKI.validate([{ name: 'contacts_remove_filter', args: { name: f.name } }], S), 'Filter entfernen'); }
}, true);

/* ---------------- Stimme ---------------- */
var sayKi0 = say;
say = function (text) {
  var v = kiCfg().voice; if (!v) return sayKi0(text);
  if (!window.speechSynthesis) return;
  try {
    speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(text);
    u.lang = v.lang || 'de-DE'; u.rate = v.rate || 1; u.pitch = v.pitch || 1;
    var vs = speechSynthesis.getVoices().filter(function (x) { return x.lang === u.lang; }); if (vs.length) u.voice = vs[v.style === 'ruhig' ? vs.length - 1 : 0];
    speechSynthesis.speak(u);
  } catch (e) {}
};

/* ---------------- Automationen: WENN … DANN … ---------------- */
var kiSeen = null;
function kiSnap() {
  var done = []; S.items.forEach(function (i) { if (i.type === 'tasks') (i.tasks || []).forEach(function (t) { if (t.d) done.push(t.id); }); });
  return { c: S.contacts.map(function (c) { return c.id; }), e: (S.events || []).map(function (x) { return x.id; }), d: done, m: (S.mail || []).filter(function (m) { return m.box === 'in' || !m.box; }).map(function (m) { return m.id; }) };
}
function kiWatch() {
  if (!S || !S.contacts) return;
  var now = kiSnap(); if (!kiSeen) { kiSeen = now; return; }
  var old = kiSeen; kiSeen = now;
  var autos = (kiCfg().automations || []).filter(function (a) { return a.on; }); if (!autos.length) return;
  var fresh = function (k) { return now[k].filter(function (id) { return old[k].indexOf(id) < 0; }); };
  fresh('c').forEach(function (id) { kiFire('kontakt_neu', { contact: S.contacts.find(function (c) { return c.id === id; }) }); });
  fresh('e').forEach(function (id) { kiFire('termin_neu', { event: S.events.find(function (x) { return x.id === id; }) }); });
  fresh('d').forEach(function (id) { var t = null; S.items.forEach(function (i) { if (i.type === 'tasks') (i.tasks || []).forEach(function (x) { if (x.id === id) t = x; }); }); kiFire('aufgabe_erledigt', { task: t }); });
  fresh('m').forEach(function (id) { kiFire('mail_neu', { mail: S.mail.find(function (m) { return m.id === id; }) }); });
}
var saveKi0 = save, kiWatchT = null;
save = function (noUndo) { saveKi0(noUndo); clearTimeout(kiWatchT); kiWatchT = setTimeout(kiWatch, 150); };
function kiFill(t, ctx) {
  var c = ctx.contact || {}, ev = ctx.event || {}, m = ctx.mail || {}, tk = ctx.task || {};
  return String(t || '').replace(/\{name\}/g, c.name || m.from || '').replace(/\{firma\}|\{firm\}/g, c.firm || '').replace(/\{ereignis\}|\{event\}/g, c.event || ev.title || ev.t || '').replace(/\{betreff\}/g, m.sub || '').replace(/\{aufgabe\}/g, tk.t || '');
}
function kiFire(trigger, ctx) {
  (kiCfg().automations || []).forEach(function (a) {
    if (!a.on || a.when.trigger !== trigger) return;
    if (a.when.filter && ctx.contact && JSON.stringify(ctx.contact).toLowerCase().indexOf(a.when.filter.toLowerCase()) < 0) return;
    kiAct(a, ctx);
  });
}
function kiAct(a, ctx) {
  var th = a.then, who = ctx.contact ? ctx.contact.name : ctx.mail ? ctx.mail.from : '';
  var text = kiFill(th.text, ctx) || (ctx.contact ? 'Nachfassen: ' + ctx.contact.name : a.name);
  a.runs = (a.runs || 0) + 1; a.last = isoDay();
  switch (th.action) {
    case 'aufgabe_anlegen': firstTasks().tasks.push({ id: uid(), t: text.slice(0, 200), d: false }); break;
    case 'notiz_anlegen': placeNew({ id: uid(), type: 'sticky', color: 'yellow', text: text.slice(0, 1000) }, null, true); break;
    case 'erinnern': S.reminders.push({ id: uid(), t: text, at: Date.now(), done: false }); break;
    case 'kontakt_markieren': if (ctx.contact) ctx.contact.vip = true; break;
    case 'mail_entwurf': S.mail.push({ id: uid(), to: kiFill(th.to, ctx) || (ctx.contact && ctx.contact.email) || (ctx.mail && ctx.mail.addr) || '', sub: a.name, body: text, at: Date.now(), read: true, box: 'draft' }); break;
    case 'mail_senden': var m = { id: uid(), to: kiFill(th.to, ctx) || (ctx.contact && ctx.contact.email) || (ctx.mail && ctx.mail.addr) || '', sub: a.name, body: text, at: Date.now(), read: true, box: 'draft' }; S.mail.push(m); setTimeout(function () { sendMail(m); }, 300); break;
    case 'nachricht_senden': case 'teilen':
      setTimeout(function () { openGate({ title: 'Automation „' + a.name + '“', what: text, dest: th.action === 'teilen' ? 'Freigabe' : 'Nachricht', who: th.to || who || 'Empfänger' }); }, 300); break;
  }
  addLog('Automation', a.name + ': ' + text, true);
  saveKi0(); render();
  toast('Automation „' + a.name + '“: ' + text, { act: undo });
}
setInterval(function () {
  if (!S || !S.cfg) return; var d = new Date(), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  (S.cfg.automations || []).forEach(function (a) { if (a.on && a.when.trigger === 'täglich' && a.last !== isoDay() && hm >= (a.when.time || '08:00')) kiAct(a, {}); });
}, 30000);

/* ---------------- Übersicht: Automationen, Filter, Stimme, KI-Modell ---------------- */
function kiManage() {
  var c = kiCfg(), au = c.automations || [], fl = c.contactFilters || [], v = c.voice, k = c.ki || {};
  var TR = { kontakt_neu: 'neuer Kontakt', termin_neu: 'neuer Termin', aufgabe_erledigt: 'Aufgabe erledigt', 'täglich': 'täglich', mail_neu: 'neue Mail' };
  var h = '<h4 class="ki-h">Automationen</h4>' + (au.length ? au.map(function (a) { return '<label class="ki-row"><input type="checkbox" name="au_' + a.id + '"' + (a.on ? ' checked' : '') + '> <b>' + esc(a.name) + '</b><span class="muted"> · wenn ' + esc(TR[a.when.trigger] + (a.when.time ? ' um ' + a.when.time : '')) + (a.runs ? ' · ' + a.runs + '× ausgeführt' : '') + '</span></label>'; }).join('') : '<p class="muted">Noch keine. Sag z. B. „Wenn ein neuer Kontakt dazukommt, dann erstelle eine Aufgabe zum Nachfassen“.</p>') +
    '<h4 class="ki-h">Eigene Kontakt-Filter</h4>' + (fl.length ? '<p class="muted">' + fl.map(function (f) { return esc(f.name); }).join(' · ') + '</p>' : '<p class="muted">Noch keine. Sag z. B. „In meinen Kontakten will ich einen Filter für Kontakte aus Hamburg“.</p>') +
    '<h4 class="ki-h">Stimme</h4><p class="muted">' + (v ? esc(v.style + ', Tempo ' + v.rate + ', ' + v.lang) : 'Standard') + '. Sag z. B. „Mach die Stimme ruhiger“.</p>' +
    '<h4 class="ki-h">Eigenes KI-Modell (optional)</h4><label class="field">Adresse deines KI-Servers<input name="kiurl" value="' + esc(k.url || '') + '" placeholder="https://ki.deine-firma.de"></label><label class="field">Modell<input name="kimodel" value="' + esc(k.model || '') + '" placeholder="z. B. qwen2.5-14b-instruct"></label>' +
    '<p class="fine">Jeder Server mit OpenAI-kompatibler Schnittstelle (llama.cpp, vLLM, Ollama). Ohne Adresse arbeitet die eingebaute Regel-KI auf diesem Gerät.</p>' +
    '<h4 class="ki-h">Grundsätze, die die KI nie bricht</h4><ul class="ki-pr">' + OrdoKI.PRINCIPLES.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>';
  dialog('KI & Automationen', h, [{ label: 'Schließen', value: null }, { label: 'Übernehmen', value: 1, dark: true }]).then(function (r) {
    if (!r) return;
    var url = String(r.f.kiurl || '').trim();
    if (url && !/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)) { toast('Der KI-Server braucht eine verschlüsselte Adresse (https://). Nichts geändert.'); return; }
    au.forEach(function (a) { if (('au_' + a.id) in r.f) a.on = !!r.f['au_' + a.id]; });
    c.ki = url ? { url: url, model: String(r.f.kimodel || '').trim() } : undefined; if (!url) delete c.ki;
    save(); toast('Gespeichert.', { act: undo });
  });
}
CMDS.push({ l: 'KI & Automationen', a: ['automationen', 'automation', 'ki', 'filter', 'stimme'], run: kiManage });
kiApplyCfg(); kiSeen = null; setTimeout(function () { kiSeen = kiSnap(); }, 0);
