import Crypto
import Foundation

/// Browser consent page for the OAuth authorization endpoint.
/// It renders everything with textContent (no HTML injection) and talks to the JSON contract
/// (GET /oauth/authorize with Accept: application/json, POST /oauth/consent) using the session cookie.
/// This is the only consent page. It is built like the device of the app (casing, dot screen with the logo, one module) and
/// repeats the tokens of `web/src/lib/theme/tokens.css` it uses (checked by `web/tests/consent-page-design.test.ts`).
enum ConsentPage {
    struct Group { let id: String; let title: String }
    struct Entry { let scope: String; let group: String; let label: String; let write: Bool; let critical: Bool }

    static let groups: [Group] = [
        Group(id: "projects", title: "Projekte & Aufgaben"), Group(id: "comments", title: "Kommentare & Anhänge"),
        Group(id: "labels", title: "Labels & Filter"), Group(id: "sharing", title: "Freigaben & Teams"),
        Group(id: "runs", title: "Agentenläufe"), Group(id: "channels", title: "Brain-Kanal"), Group(id: "machines", title: "Rechner"), Group(id: "account", title: "Konto"), Group(id: "admin", title: "Administration")]

    static let catalog: [Entry] = [
        Entry(scope: "projects:read", group: "projects", label: "Deine Projekte lesen", write: false, critical: false),
        Entry(scope: "projects:write", group: "projects", label: "Projekte anlegen und ändern (neue Projekte sind automatisch freigegeben)", write: true, critical: false),
        Entry(scope: "priorities:write", group: "projects", label: "Vorrang deiner Projekte ändern (bestimmt, woran Agenten zuerst arbeiten)", write: true, critical: true),
        Entry(scope: "tasks:read", group: "projects", label: "Aufgaben, Spalten und Planung lesen", write: false, critical: false),
        Entry(scope: "tasks:write", group: "projects", label: "Aufgaben anlegen, ändern und verschieben", write: true, critical: false),
        Entry(scope: "comments:write", group: "comments", label: "Kommentare und Rückfragen schreiben", write: true, critical: false),
        Entry(scope: "attachments:read", group: "comments", label: "Anhänge lesen", write: false, critical: false),
        Entry(scope: "attachments:write", group: "comments", label: "Anhänge hinzufügen und entfernen", write: true, critical: false),
        Entry(scope: "labels:read", group: "labels", label: "Eigene private Labels lesen", write: false, critical: false),
        Entry(scope: "labels:write", group: "labels", label: "Eigene private Labels verwalten und Aufgaben zuordnen", write: true, critical: false),
        Entry(scope: "filters:read", group: "labels", label: "Eigene gespeicherte Filter lesen und ausführen", write: false, critical: false),
        Entry(scope: "filters:write", group: "labels", label: "Eigene gespeicherte Filter verwalten", write: true, critical: false),
        Entry(scope: "sharing:read", group: "sharing", label: "Freigaben und Sichtbarkeit der freigegebenen Projekte lesen", write: false, critical: false),
        Entry(scope: "sharing:write", group: "sharing", label: "Freigaben für die freigegebenen Projekte setzen (Entzug nur nach Bestätigung)", write: true, critical: true),
        Entry(scope: "teams:read", group: "sharing", label: "Eigene Teams und deren Mitglieder lesen", write: false, critical: false),
        Entry(scope: "teams:write", group: "sharing", label: "Teams anlegen und Personen einladen", write: true, critical: true),
        Entry(scope: "agents:read", group: "runs", label: "Agentenstatus, Fortschritt und Rückfragen lesen", write: false, critical: false),
        Entry(scope: "runs:read", group: "runs", label: "Lokale Agentenläufe und Mac-Geräte lesen", write: false, critical: false),
        Entry(scope: "runs:write", group: "runs", label: "Agentenläufe auf deinen Macs starten und stoppen", write: true, critical: true),
        Entry(scope: "channels:read", group: "channels", label: "Den Brain-Kanal (Sprach- und Textnachrichten) lesen", write: false, critical: false),
        Entry(scope: "channels:write", group: "channels", label: "In den Brain-Kanal schreiben", write: true, critical: false),
        Entry(scope: "machines:write", group: "machines", label: "Messwerte deiner Rechner melden", write: true, critical: false),
        Entry(scope: "account:read", group: "account", label: "Eigene Darstellungs- und Benachrichtigungseinstellungen lesen", write: false, critical: false),
        Entry(scope: "account:write", group: "account", label: "Eigene Darstellungs- und Benachrichtigungseinstellungen ändern", write: true, critical: false),
        Entry(scope: "admin:read", group: "admin", label: "Als Administrator Konten und Einladungen lesen (nur lesend)", write: false, critical: true),
        Entry(scope: "admin:write", group: "admin", label: "Als Administrator festlegen, welche Projekte beim Sprechen nur lokal bleiben", write: true, critical: true)]

    /// Static catalog as JSON for the page script (only constants from this file, so the script hash stays stable).
    static var catalogJSON: String {
        let g = groups.map { ["id": $0.id, "title": $0.title] }
        let c = catalog.map { ["scope": $0.scope, "group": $0.group, "label": $0.label, "write": $0.write, "critical": $0.critical] as [String: Any] }
        let data = (try? JSONSerialization.data(withJSONObject: ["groups": g, "scopes": c], options: [.sortedKeys])) ?? Data("{}".utf8)
        return String(decoding: data, as: UTF8.self)
    }

    static var script: String { scriptTemplate.replacingOccurrences(of: "__CATALOG__", with: catalogJSON) }

    static let scriptTemplate = """
    const CATALOG = __CATALOG__;
    const q = location.search;
    // The colour scheme chosen in the app (same origin), otherwise the system's.
    const systemDark = matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      let mode = null;
      try { mode = localStorage.getItem('todo.theme'); } catch (e) {}
      const dark = mode === 'dark' || (mode !== 'light' && mode !== 'cream' && systemDark.matches);
      document.documentElement.className = dark ? 'dark' : mode === 'cream' ? 'cream' : '';
    };
    applyTheme();
    systemDark.addEventListener('change', applyTheme);
    const root = document.getElementById('root');
    const el = (tag, text, parent, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; (parent || root).appendChild(e); return e; };
    const card = (parent) => el('section', '', parent, 'card');
    async function main() {
      const r = await fetch('/oauth/authorize' + q, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      if (r.status === 401) {
        // Not signed in (or session ended): sign in via the PWA and return to this exact authorization request.
        location.replace('/login?next=' + encodeURIComponent('/oauth/authorize' + q));
        return;
      }
      // A server that cannot answer is no verdict on the request.
      if (r.status === 429 || r.status >= 500) throw new Error('unavailable');
      root.textContent = '';
      if (!r.ok) { const c = card(); c.classList.add('head'); el('h1', 'Anfrage ungültig', c); el('p', 'Diese Anfrage zum Verbinden ist ungültig oder abgelaufen.', c, 'muted'); el('p', 'Schließe diese Seite und starte das Verbinden im Programm noch einmal.', c, 'muted'); return; }
      const d = await r.json();

      const head = card();
      head.classList.add('head');
      const name = String(d.client_name || 'Anwendung');
      el('h1', name + ' möchte auf dein Todolino zugreifen', head);
      el('p', 'Prüfe die Berechtigungen und wähle, welche Projekte freigegeben werden. Du kannst den Zugriff jederzeit widerrufen.', head, 'muted');
      const back = el('p', 'Danach geht es zurück zu: ', head, 'back');
      el('span', d.redirect_uri, back, 'uri');
      // Card 29C9D538: the voice profile saves in the person's name, so the page has to say it.
      if (d.profile === 'dot') el('p', 'Sprachassistent: Er liest Offenes vor und kann Fragen beantworten, Reviews entscheiden und Karten anlegen, in deinem Namen und erst nach deinem Ja. Löschen, Deployen und Freigaben kann er nicht.', head, 'muted');

      // ADR 0036: what this sign-in would take over has to be readable before the click.
      const old = d.takeover;
      let take = null, lostLine = null;
      const has = (ids, value) => ids.some(id => id.toUpperCase() === value.toUpperCase());
      if (old) {
        const tc = card(); tc.id = 'takeover';
        const what = old.mandate ? 'Projekte und Brain-Vollmacht' : 'Projekte';
        el('h2', what + ' übernehmen', tc);
        const row = el('label', '', tc, 'prow takerow');
        take = el('input', '', row); take.type = 'checkbox'; take.id = 'takebox'; take.checked = true;
        el('span', what + ' von „' + old.name + '“ übernehmen', row, 'pname');
        const n = old.project_ids.length;
        const chosen = old.selection || (old.mandate && old.mandate.selection)
          ? 'Die bisherige Auswahl ist unten voreingestellt: Angehakt sind nur ausdrücklich genannte Projekte, Gruppen und Ausnahmen gelten als Regel.'
          : (n === 1 ? '1 Projekt ist' : n + ' Projekte sind') + ' unten vorausgewählt.';
        el('p', chosen + ' Die bisherige Verbindung „' + old.name + '“ wird dabei beendet.' + (old.reason === 'replay' ? ' Sie wurde zuvor aus Sicherheitsgründen abgemeldet.' : ''), tc, 'muted');
        if (old.mandate) {
          const m = old.mandate.project_names;
          el('p', 'Brain-Vollmacht in ' + (m.length === 1 ? 'diesem Projekt' : 'diesen ' + m.length + ' Projekten') + ': ' + m.join(', ') + '.', tc, 'mandate');
          el('p', 'Die neue Verbindung darf dort in deinem Auftrag Reviews entscheiden, Fragen beantworten, Pläne freigeben oder Änderungen verlangen, die Pipeline-Einstellungen ändern und diese Projekte für deine anderen Verbindungen freigeben oder entziehen.', tc, 'mandate');
          if (old.mandate.selection) el('p', 'Die Vollmacht folgt einer Regel (Projektgruppen oder „alle außer“): Neue Projekte, die darunter fallen, kommen automatisch dazu. Vollmacht-Projekte, die unten weder angehakt noch über die Regel der neuen Verbindung dabei sind, fallen dauerhaft aus der Vollmacht.', tc, 'mandate');
          else el('p', 'Alle Vollmacht-Projekte sind unten vorausgewählt, auch solche, die bisher nicht freigegeben waren. Was du unten abwählst, fällt auch aus der Vollmacht.', tc, 'muted');
          lostLine = el('p', '', tc, 'warning'); lostLine.id = 'lost'; lostLine.hidden = true; lostLine.setAttribute('aria-live', 'polite');
        }
        if (old.match === 'name') el('p', 'Achtung: Nur am gleichen Namen erkannt. Dieses Programm hat sich neu angemeldet, und Namen kann jedes Programm frei wählen. Übernimm nur, wenn du diese Anmeldung gerade selbst auf deinem Gerät gestartet hast.', tc, 'warning');
      } else if (d.takeover_ambiguous) {
        const tc = card(); tc.id = 'takeover';
        el('h2', 'Nichts wird übernommen', tc);
        el('p', 'Mehrere frühere Verbindungen passen zu dieser Anmeldung. Wähle die Projekte unten selbst; eine Brain-Vollmacht erteilst du danach in den Einstellungen.', tc, 'muted');
      }

      const nc = card();
      const nl = el('label', 'Name der Verbindung', nc, 'fieldlabel'); nl.htmlFor = 'conname';
      const nameInput = el('input', '', nc, 'search namefield'); nameInput.id = 'conname'; nameInput.type = 'text'; nameInput.maxLength = 80; nameInput.autocomplete = 'off';
      nameInput.value = String(d.default_name || name).slice(0, 80);
      el('p', 'So erscheint diese Verbindung später im Teilen-Fenster und in den Einstellungen, zum Beispiel „Mac mini Claude Code“. Du kannst sie dort umbenennen.', nc, 'muted');

      const perms = card();
      el('h2', 'Berechtigungen', perms);
      const byScope = {}; CATALOG.scopes.forEach(s => { byScope[s.scope] = s; });
      const known = new Set(CATALOG.scopes.map(s => s.scope));
      const unknown = d.scopes.filter(s => !known.has(s));
      let anyCritical = false;
      CATALOG.groups.forEach(g => {
        const items = CATALOG.scopes.filter(s => s.group === g.id && d.scopes.includes(s.scope));
        if (!items.length) return;
        const sec = el('section', '', perms, 'group');
        const h = el('h3', g.title, sec); h.id = 'g-' + g.id; sec.setAttribute('aria-labelledby', h.id);
        const ul = el('ul', '', sec, 'scopes');
        items.forEach(s => {
          const li = el('li', '', ul, s.critical ? 'scope critical' : 'scope');
          const kind = s.critical ? 'Kritisch' : (s.write ? 'Schreiben' : 'Lesen');
          if (s.critical) anyCritical = true;
          el('span', kind, li, 'badge ' + (s.critical ? 'crit' : (s.write ? 'write' : 'read')));
          el('span', s.label, li, 'label');
        });
      });
      if (unknown.length) {
        const sec = el('section', '', perms, 'group'); el('h3', 'Weitere', sec);
        const ul = el('ul', '', sec, 'scopes');
        unknown.forEach(s => { const li = el('li', '', ul, 'scope'); el('span', s, li, 'label'); });
      }
      el('p', (anyCritical ? 'Kritisch markierte Berechtigungen können Zugriff und Freigaben verändern. ' : '') + 'Größere Aktionen, zum Beispiel Löschen oder der Entzug von Freigaben, musst du weiterhin in der Todolino-App bestätigen.', perms, 'notice');

      const pc = el('fieldset', '', root, 'card');
      el('legend', 'Projekte freigeben', pc);
      el('p', 'Freigegeben wird nur, was du hier wählst: einzelne Projekte, deine Projektgruppen oder alle deine Projekte mit Ausnahmen. Mit dem Haken „mit Unterprojekten“ gehören auch alle Unterprojekte dazu, die später entstehen.', pc, 'muted');
      el('p', 'Für jedes Projekt gelten die Rechte deiner Rolle.', pc, 'muted');
      if (d.scopes.includes('projects:write')) el('p', 'Projekte, die über diese Verbindung neu angelegt werden, sind automatisch freigegeben.', pc, 'muted');
      // ADR 0037: the choice is explicit projects and groups, or all own projects except some. The server computes what it reaches.
      const groups = d.groups || [];
      const modes = el('div', '', pc, 'modes'); modes.setAttribute('role', 'radiogroup'); modes.setAttribute('aria-label', 'Umfang');
      const radio = (value, text) => {
        const row = el('label', '', modes, 'prow');
        const r = el('input', '', row); r.type = 'radio'; r.name = 'selmode'; r.value = value; r.id = 'mode-' + value;
        el('span', text, row, 'pname');
        // Exclusions of the other mode would act invisibly, so a switch starts without them.
        r.addEventListener('change', () => { exGroups.boxes.concat(exProjects.boxes).forEach(b => { b.checked = false; }); exclusionsTouched = false; update(); });
        return r;
      };
      const modeSelected = radio('selected', 'Gewählte Projekte und Gruppen');
      const modeAll = radio('all_except', 'Alle meine Projekte außer …');
      modeSelected.checked = true;
      const hint = el('p', '', pc, 'warning'); hint.id = 'selhint'; hint.hidden = true;
      let exclusionsTouched = false;
      const checkList = (title, cls, items, parent) => {
        const wrap = el('div', '', parent, cls);
        el('h3', title, wrap);
        const list = el('div', '', wrap, 'plist');
        const out = items.map(item => {
          const row = el('label', '', list, 'prow');
          const cb = el('input', '', row); cb.type = 'checkbox'; cb.value = item.id;
          el('span', item.name, row, 'pname');
          cb.addEventListener('change', () => { exclusionsTouched = true; update(); });
          return cb;
        });
        return { wrap: wrap, boxes: out };
      };
      const roleNames = { read: 'Lesen', comment: 'Kommentieren', edit: 'Bearbeiten', manage: 'Verwalten' };
      // Card BBD9F607: the ticks of a project (chosen itself, sub-projects included). A row below a chosen project with sub-projects
      // shows what the server will do: on, unless the person deselects it.
      const key = id => id.toUpperCase();
      const byID = new Map(d.projects.map(p => [key(p.id), p]));
      const kidsOf = new Map();
      d.projects.forEach(p => { const k = p.parentID ? key(p.parentID) : ''; if (!kidsOf.has(k)) kidsOf.set(k, []); kidsOf.get(k).push(key(p.id)); });
      const chosen = new Set(), withSubs = new Set();
      const parentOf = id => { const p = byID.get(id); const k = p && p.parentID ? key(p.parentID) : null; return k && byID.has(k) ? k : null; };
      // `strict`: a deselected project ends the branch, as on the server.
      const below = (id, strict) => {
        const seen = new Set([id]);
        for (let a = parentOf(id); a && !seen.has(a); a = parentOf(a)) {
          if (strict && isOut(a)) return false;
          if (chosen.has(a) && withSubs.has(a)) return true;
          seen.add(a);
        }
        return false;
      };
      const personallyOwned = p => p.isOwner && p.ownerType === 'person';
      const sorted = d.projects.slice().sort((a, b) => a.name.localeCompare(b.name, 'de'));
      const inGroups = groups.length ? checkList('Gruppen freigeben', 'grouplist', groups, pc) : { wrap: null, boxes: [] };
      const exGroups = groups.length ? checkList('Gruppen ausschließen', 'exgrouplist', groups, pc) : { wrap: null, boxes: [] };
      const exProjects = checkList('Projekte ausschließen', 'exprojectlist', sorted, pc);
      const exBox = id => exProjects.boxes.find(b => key(b.value) === id);
      function isOut(id) {
        const b = exBox(id);
        return !!(b && b.checked) || groups.some(g => exGroups.boxes.some(x => x.checked && x.value === g.id) && has(g.project_ids, id));
      }
      const extra = el('h3', '', pc); extra.id = 'projectheading';
      const boxes = [], subBoxes = [];
      function choose(id, on) {
        const ex = exBox(id);
        if (below(id, true)) {
          if (ex) ex.checked = !on;
          if (!on) { chosen.delete(id); withSubs.delete(id); }
        } else if (on) { chosen.add(id); withSubs.add(id); }
        else { chosen.delete(id); withSubs.delete(id); }
      }
      const count = el('p', '', pc, 'count'); count.setAttribute('aria-live', 'polite');
      if (d.projects.length === 0) {
        el('p', 'Keine lesbaren Projekte vorhanden.', pc, 'muted');
      } else {
        const tools = el('div', '', pc, 'tools');
        const sl = el('label', 'Projekte suchen', tools, 'sr'); sl.htmlFor = 'psearch';
        const search = el('input', '', tools, 'search'); search.type = 'search'; search.id = 'psearch'; search.placeholder = 'Projekte suchen …'; search.autocomplete = 'off';
        const all = el('button', 'Alle', tools, 'btn small'); all.type = 'button';
        const none = el('button', 'Keine', tools, 'btn small'); none.type = 'button';
        const list = el('div', '', pc, 'plist');
        const sections = [];
        const rows = [];
        const addSection = (title, projects) => {
          if (!projects.length) return;
          const section = el('div', '', list, 'project-section');
          section.setAttribute('role', 'group'); section.setAttribute('aria-label', title);
          el('p', title, section, 'project-section-title');
          const ids = new Set(projects.map(p => p.id));
          const kids = new Map();
          projects.forEach(p => {
            const parent = ids.has(p.parentID) ? p.parentID : '';
            if (!kids.has(parent)) kids.set(parent, []);
            kids.get(parent).push(p);
          });
          const seen = new Set();
          const sectionRows = [];
          const walk = (parent, depth) => (kids.get(parent) || []).forEach(p => {
            if (seen.has(p.id)) return; seen.add(p.id);
            const item = el('div', '', section, 'pitem');
            const row = el('label', '', item, 'prow');
            const indent = 0.75 + Math.min(depth, 4) * 0.75;
            row.style.paddingLeft = indent + 'rem';
            const cb = el('input', '', row); cb.type = 'checkbox'; cb.value = p.id;
            const text = el('span', '', row, 'project-text');
            const name = el('span', p.name, text, 'pname'); name.id = 'project-name-' + p.id;
            const role = el('span', personallyOwned(p) ? 'Eigentümer' : roleNames[p.role], text, 'project-role');
            role.id = 'project-role-' + p.id;
            cb.setAttribute('aria-labelledby', name.id); cb.setAttribute('aria-describedby', role.id);
            const subs = el('label', '', item, 'prow subrow');
            subs.style.paddingLeft = (indent + 2) + 'rem';
            const sb = el('input', '', subs); sb.type = 'checkbox'; sb.dataset.subs = p.id;
            const subText = el('span', 'mit Unterprojekten', subs, 'pname'); subText.id = 'project-subs-' + p.id;
            sb.setAttribute('aria-labelledby', subText.id + ' ' + name.id);
            item.dataset.name = p.name.toLowerCase();
            cb.addEventListener('change', () => { choose(key(p.id), cb.checked); exclusionFollows(cb); update(); });
            sb.addEventListener('change', () => { if (sb.checked) withSubs.add(key(p.id)); else withSubs.delete(key(p.id)); update(); });
            boxes.push(cb);
            subBoxes.push({ id: key(p.id), row: subs, box: sb });
            rows.push(item);
            sectionRows.push(item);
            walk(p.id, depth + 1);
          });
          walk('', 0);
          sections.push({ section, rows: sectionRows });
        };
        addSection('Eigene', sorted.filter(personallyOwned));
        addSection('Mit mir geteilt', sorted.filter(p => !personallyOwned(p)));
        const none0 = el('p', 'Kein Projekt gefunden.', pc, 'muted'); none0.hidden = true;
        search.addEventListener('input', () => {
          const t = search.value.trim().toLowerCase();
          rows.forEach(row => { row.hidden = t !== '' && !row.dataset.name.includes(t); });
          sections.forEach(group => { group.section.hidden = group.rows.every(row => row.hidden); });
          none0.hidden = rows.some(row => !row.hidden);
        });
        const setVisible = (v) => { rows.forEach(row => { if (row.hidden) return; const id = key(row.querySelector('input').value); if (v !== shows(id)) choose(id, v); }); update(); };
        all.onclick = () => setVisible(true);
        none.onclick = () => setVisible(false);
      }
      function shows(id) { return below(id, true) ? !isOut(id) : chosen.has(id); }
      const picked = () => d.projects.filter(p => chosen.has(key(p.id))).map(p => p.id);
      const summary = el('p', '', root, 'card summary'); summary.id = 'summary'; summary.setAttribute('aria-live', 'polite');
      const bar = el('div', '', root, 'bar');
      // In the sticky bar, so it is in view wherever the person tapped a button.
      const msg = el('p', '', bar, 'msg'); msg.setAttribute('role', 'alert');
      const no = el('button', 'Ablehnen', bar, 'btn secondary'); no.type = 'button';
      const ok = el('button', 'Erlauben', bar, 'btn primary'); ok.type = 'button';
      const effective = el('div', '', pc, 'effective'); effective.id = 'effective'; effective.setAttribute('aria-live', 'polite');
      const checked = (list) => list.filter(b => b.checked).map(b => b.value);
      function rule() {
        const all = modeAll.checked;
        const r = { mode: all ? 'all_except' : 'selected', groupIDs: all ? [] : checked(inGroups.boxes),
          excludedProjectIDs: checked(exProjects.boxes), excludedGroupIDs: checked(exGroups.boxes) };
        r.subtreeProjectIDs = picked().filter(id => withSubs.has(key(id)));
        return r;
      }
      // A taken-over project the person unticks must leave even if a group or "all except" still brings it.
      function exclusionFollows(cb) {
        if (!cb.dataset.taken || below(key(cb.value), true)) return;
        const ex = exProjects.boxes.find(b => b.value === cb.value);
        if (!ex) return;
        const brought = modeAll.checked || groups.some(g => checked(inGroups.boxes).includes(g.id) && has(g.project_ids, cb.value));
        ex.checked = !cb.checked && brought;
      }
      // ADR 0036/0037: what the mandate loses with this choice is said before the click.
      function showLost(ids) {
        if (!lostLine) return;
        const lost = take.checked && ids ? old.mandate.project_names.filter((name, i) => !has(ids, old.mandate.project_ids[i])) : [];
        lostLine.hidden = !lost.length;
        lostLine.textContent = lost.length ? 'Fällt mit dieser Auswahl aus der Vollmacht: ' + lost.join(', ') + '.' : '';
      }
      // Card BBD9F607: what applies, in one sentence right before the decision. The numbers come from the server's answer.
      function summarize(ids) {
        const reached = new Set(ids.map(key));
        const names = list => list.join(', ').replace(/, ([^,]*)$/, ' und $1');
        const reachedBelow = id => { const seen = new Set([id]); const walk = k => (kidsOf.get(k) || []).reduce((n, c) => { if (seen.has(c)) return n; seen.add(c); return n + (reached.has(c) ? 1 : 0) + walk(c); }, 0); return walk(id); };
        const parts = d.projects.filter(p => chosen.has(key(p.id)) && !below(key(p.id), true) && reached.has(key(p.id)))
          .sort((a, b) => a.name.localeCompare(b.name, 'de')).map(p => {
            const id = key(p.id);
            if (!withSubs.has(id)) return p.name + (kidsOf.has(id) && !reachedBelow(id) ? ' (ohne Unterprojekte)' : '');
            const n = reachedBelow(id);
            return p.name + (n ? ' (mit ' + (n === 1 ? '1 Unterprojekt' : n + ' Unterprojekten') + ', künftige eingeschlossen)' : ' (künftige Unterprojekte eingeschlossen)');
          });
        if (!modeAll.checked) groups.filter(g => checked(inGroups.boxes).includes(g.id)).forEach(g => parts.push('Gruppe „' + g.name + '“ (neue Projekte eingeschlossen)'));
        // Everything left out is named, also an unticked row below a tick (its own sub-projects are out with it).
        const inChosenGroup = id => groups.some(g => checked(inGroups.boxes).includes(g.id) && has(g.project_ids, id));
        const outAbove = id => { for (let p = parentOf(id), n = 0; p && n < 100; p = parentOf(p), n++) if (isOut(p)) return true; return false; };
        const out = exGroups.boxes.filter(b => b.checked).map(b => 'Gruppe „' + groups.find(g => g.id === b.value).name + '“').concat(exProjects.boxes.filter(b => b.checked && (modeAll.checked || inChosenGroup(b.value) || !outAbove(key(b.value)))).map(b => byID.get(key(b.value)).name + (reachedBelow(key(b.value)) ? ' (Unterprojekte davon bleiben freigegeben)' : '')));
        const except = out.length ? ', außer ' + names(out) : '';
        if (modeAll.checked) parts.unshift('alle deine Projekte, auch künftige' + except);
        const writes = d.scopes.some(s => /^(projects|tasks|comments|attachments):write$/.test(s));
        // The connection never gets more than the person has.
        const readOnly = writes ? d.projects.filter(p => p.role === 'read' && reached.has(key(p.id))).map(p => p.name) : [];
        if (parts.length && d.scopes.includes('projects:write')) parts.push('Projekte, die diese Verbindung selbst anlegt');
        if (parts.length) return (writes ? 'Darf lesen und schreiben in: ' : 'Darf lesen in: ') + parts.join('; ') + (modeAll.checked ? '' : except) +
          (readOnly.length ? ', davon nur lesen in: ' + names(readOnly) : '') + '.';
        return d.scopes.includes('projects:write') ? 'Darf nur in Projekten arbeiten, die diese Verbindung selbst anlegt.' : nothingChosen;
      }
      const nothingChosen = 'Wähle mindestens ein Projekt oder eine Gruppe, dann kannst du den Zugriff erlauben.';
      let asked = 0;
      async function preview() {
        const mine = ++asked, r = rule();
        // Only a choice the server has checked and the sentence names can be allowed.
        ok.disabled = true;
        const byRule = r.mode === 'all_except' || r.groupIDs.length > 0 || exProjects.wrap.hidden === false;
        showLost(null);
        summary.textContent = 'Die Auswahl wird geprüft …';
        effective.textContent = byRule ? 'Wirksame Projekte werden berechnet …' : '';
        const res = await fetch('/v1/project-selection/preview', { method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectIDs: picked(), selection: r }) });
        if (mine !== asked) return;
        if (!res.ok) throw new Error('preview');
        const out = await res.json();
        if (mine !== asked) return;
        const names = {}; d.projects.forEach(p => { names[p.id.toUpperCase()] = p.name; });
        const label = (id) => names[id.toUpperCase()] || id.slice(0, 8);
        const list = out.projectIDs.map(label).sort((a, b) => a.localeCompare(b, 'de'));
        // The sentence above the buttons says what applies; the names behind a rule are here for whoever wants to check them.
        effective.textContent = '';
        if (byRule) {
          const more = el('details', '', effective);
          el('summary', list.length === 0 ? 'Jetzt kein Projekt' : list.length === 1 ? 'Jetzt 1 Projekt' : 'Jetzt ' + list.length + ' Projekte', more);
          if (list.length) el('p', ' ' + list.join(', ') + '.', more);
          if (out.agentCreatedProjectIDs.length) el('p', ' Nicht enthalten, weil von einem Agenten angelegt oder dir übertragen: ' + out.agentCreatedProjectIDs.map(label).join(', ') + '.', more);
        }
        summary.textContent = summarize(out.projectIDs);
        ok.disabled = summary.textContent === nothingChosen;
        showLost(out.projectIDs);
      }
      function update() {
        const all = modeAll.checked;
        // A taken-over choice may carry exclusions in mode "selected" too; then they are shown.
        const ruled = all || checked(inGroups.boxes).length > 0 || checked(exGroups.boxes).length > 0;
        // Without a rule a deselected sub-project is its unticked row; once nothing above it is ticked it has nothing left to say.
        const loose = exProjects.boxes.filter(b => b.checked && !below(key(b.value), false));
        if (!ruled && !exclusionsTouched) loose.forEach(b => { b.checked = false; });
        const excluding = ruled || (exclusionsTouched && loose.length > 0);
        boxes.forEach(b => { b.checked = shows(key(b.value)); });
        subBoxes.forEach(s => {
          s.row.hidden = !chosen.has(s.id) || below(s.id, true);
          s.box.checked = withSubs.has(s.id);
        });
        if (inGroups.wrap) { inGroups.wrap.hidden = all; exGroups.wrap.hidden = !excluding; }
        exProjects.wrap.hidden = !excluding;
        extra.textContent = all ? 'Zusätzlich (zum Beispiel geteilte Projekte)' : 'Einzelne Projekte';
        const grouped = !all && checked(inGroups.boxes).length > 0;
        hint.hidden = !all && !grouped;
        hint.textContent = all ? 'Gilt für alle Projekte, die dir gehören, und für Teamprojekte, die du verwaltest, auch für künftige. Ausschlüsse gewinnen immer.' : 'Neue Projekte dieser Gruppen kommen automatisch dazu.';
        count.textContent = boxes.filter(b => b.checked).length + ' von ' + boxes.length + ' Projekten ausgewählt';
        const mine = asked + 1;
        preview().catch(() => { if (mine !== asked) return; effective.textContent = ''; summary.textContent = 'Die Auswahl konnte nicht geprüft werden. Lade die Seite neu, bevor du erlaubst.'; });
      }
      if (take) {
        const fresh = nameInput.value;
        // Only what was named is ticked, in the connection and in the mandate; groups and exclusions move as a rule,
        // their members are not frozen into the list.
        const old_rule = old.selection, m = old.mandate;
        const named = old.explicit_project_ids.concat(m ? (m.selection ? m.selection.projectIDs : m.project_ids) : []);
        const apply = () => {
          boxes.forEach(b => {
            const id = key(b.value);
            if (!has(old.project_ids, b.value) && !has(named, b.value)) return;
            const on = take.checked && has(named, b.value);
            if (on) chosen.add(id); else chosen.delete(id);
            // Never asked before: sub-projects are suggested; a decision of the person stays.
            if (on && (!old_rule || !old_rule.subtreesDecided || has(old_rule.subtreeProjectIDs, b.value))) withSubs.add(id); else withSubs.delete(id);
            b.dataset.taken = on ? '1' : '';
          });
          if (old_rule) {
            const on = take.checked;
            (on && old_rule.mode === 'all_except' ? modeAll : modeSelected).checked = true;
            inGroups.boxes.forEach(b => { b.checked = on && has(old_rule.groupIDs, b.value); });
            exGroups.boxes.forEach(b => { b.checked = on && has(old_rule.excludedGroupIDs, b.value); });
            exProjects.boxes.forEach(b => { b.checked = on && has(old_rule.excludedProjectIDs, b.value); });
            // Exclusions below a tick are unticked rows of the tree; only the others need the list of exclusions.
            exclusionsTouched = on && exProjects.boxes.some(b => b.checked && !below(key(b.value), false));
          }
          nameInput.value = take.checked ? String(old.name).slice(0, 80) : fresh;
          update();
        };
        take.addEventListener('change', apply);
        apply();
      }
      update();

      async function send(approve) {
        const ids = picked();
        const selection = rule();
        if (approve && ids.length === 0 && selection.mode === 'selected' && !selection.groupIDs.length && !d.scopes.includes('projects:write')) { msg.textContent = 'Bitte mindestens ein Projekt oder eine Gruppe wählen.'; return; }
        const locked = ok.disabled;
        msg.textContent = ''; ok.disabled = true; no.disabled = true;
        try {
          const res = await fetch('/oauth/consent', { method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ consent_token: d.consent_token, approve: approve, project_ids: approve ? ids : [], connection_name: approve ? nameInput.value : undefined,
              takeover_grant_id: approve && take && take.checked ? old.grant_id : undefined, selection: approve ? selection : undefined }) });
          if (res.status === 401) { location.replace('/login?next=' + encodeURIComponent('/oauth/authorize' + q)); return; }
          if (!res.ok) {
            msg.textContent = res.status === 409 ? 'Die bisherige Verbindung hat sich inzwischen geändert. Lade die Seite neu und prüfe die Übernahme.'
              : res.status === 429 || res.status >= 500 ? 'Das hat nicht geklappt. Versuche es in einem Moment noch einmal.'
              : 'Das hat nicht geklappt. Lade die Seite neu. Hilft das nicht, starte das Verbinden im Programm noch einmal.';
            no.disabled = false; update(); return;
          }
          location.href = (await res.json()).redirect_uri;
        } catch (e) {
          // No update() here: its preview would fail too and keep the button locked.
          msg.textContent = 'Keine Verbindung. Prüfe dein Netz und versuche es noch einmal.';
          ok.disabled = locked; no.disabled = false;
        }
      }
      ok.onclick = () => send(true);
      no.onclick = () => send(false);
    }
    main().catch(() => { root.textContent = ''; el('p', 'Die Seite konnte nicht geladen werden. Prüfe dein Netz und lade sie neu.'); });
    """

    static var csp: String {
        let hash = Data(SHA256.hash(data: Data(script.utf8))).base64EncodedString()
        return "default-src 'none'; script-src 'sha256-\(hash)'; connect-src 'self'; img-src 'self'; font-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    }

    static let style = """
    :root{
      color-scheme:light;
      --canvas:#cfd1d5;--raised:#ffffff;--sunken:#dadce0;--hover:#f3f4f5;--line:rgb(12 13 16 / 8%);--line-strong:rgb(12 13 16 / 20%);
      --text:#15161a;--text-2:#3f4248;--text-3:#505359;--warn:#6e4400;--module-top:#ffffff;--module-bottom:#f2f3f5;
      --well:#dadce0;--well-shadow:inset 0 2px 4px rgb(0 0 0 / 20%), 0 1px 0 #ffffff;
      --edge:inset 0 1px 0 #ffffff, inset 0 0 0 1px rgb(0 0 0 / 5%), 0 16px 30px -16px rgb(0 0 0 / 40%), 0 1px 2px rgb(0 0 0 / 20%);
      --key-top:#ffffff;--key-bottom:#eff0f2;--key-rim:#b4b7bd;--primary-top:#38393c;--primary-bottom:#1d1e20;--primary-text:#ffffff;--primary-rim:#000000;
      --tick-on:#232325;--screen-top:#17181a;--screen-bottom:#0a0b0c;--screen-ink:#f3f3f1;--screen-dot:#5d5e63;
      --device-top:#f1f2f4;--device-bottom:#e4e5e8;
      --device-edge:inset 0 1px 0 rgb(255 255 255 / 80%), 0 0 0 1px rgb(12 13 16 / 6%), 0 14px 30px -16px rgb(20 22 26 / 45%), 0 2px 4px rgb(20 22 26 / 10%);
    }
    :root.cream{
      --canvas:#d6d6d2;--raised:#f4f4f0;--sunken:#d9d8d3;--hover:#ebeae6;--text:#161617;--text-2:#3f4044;--text-3:#4d4e52;
      --module-top:#f8f8f5;--module-bottom:#e9e8e4;--well:#d3d2cd;--key-bottom:#ecebe7;--key-rim:#b3b2ac;--primary-top:#3d3e42;
      --device-top:#efefec;--device-bottom:#e6e6e3;
    }
    .dark{
      color-scheme:dark;
      --canvas:#070708;--raised:#26272a;--sunken:#0d0e0f;--hover:#323337;--line:rgb(255 255 255 / 8%);--line-strong:rgb(255 255 255 / 16%);
      --text:#f3f3f1;--text-2:#bcbdc0;--text-3:#9fa0a5;--warn:#ffc81f;--module-top:#2c2d30;--module-bottom:#1f2022;
      --well:#0d0e0f;--well-shadow:inset 0 2px 5px #000000, 0 1px 0 rgb(255 255 255 / 8%);
      --edge:inset 0 1px 0 rgb(255 255 255 / 13%), inset 0 0 0 1px rgb(255 255 255 / 5%), 0 16px 34px -14px #000000, 0 2px 3px rgb(0 0 0 / 60%);
      --key-top:#424348;--key-bottom:#2d2e31;--key-rim:#0a0a0b;--primary-top:#ffffff;--primary-bottom:#dcdcd9;--primary-text:#111111;--primary-rim:#85858a;
      --tick-on:#ececea;--device-top:#232428;--device-bottom:#18191c;
      --device-edge:inset 0 1px 0 rgb(255 255 255 / 13%), 0 0 0 1px rgb(255 255 255 / 5%), 0 14px 30px -14px #000000, 0 2px 4px rgb(0 0 0 / 60%);
    }
    @font-face{font-family:'Geist Variable';font-style:normal;font-display:swap;font-weight:100 900;src:url(/fonts/geist-latin.woff2) format('woff2')}
    @font-face{font-family:'Geist Mono Variable';font-style:normal;font-display:swap;font-weight:100 900;src:url(/fonts/geist-mono-latin.woff2) format('woff2')}
    *{box-sizing:border-box}
    html{-webkit-text-size-adjust:100%;background:var(--canvas)}
    body{margin:0;color:var(--text);font:1rem/1.5 'Geist Variable',ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
    main{min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1.5rem .75rem}
    .device{width:100%;max-width:36rem;min-width:0;display:flex;flex-direction:column;gap:.5rem;padding:.625rem;border-radius:1.625rem;background:linear-gradient(180deg,var(--device-top),var(--device-bottom)) var(--device-bottom);box-shadow:var(--device-edge)}
    .screen{position:relative;isolation:isolate;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.75rem;margin:5px;padding:.875rem 1rem;border-radius:1rem;background:linear-gradient(170deg,var(--screen-top),var(--screen-bottom) 45%);box-shadow:inset 0 2px 10px var(--screen-bottom),0 0 0 5px var(--well);color:var(--screen-ink)}
    .dots{position:absolute;inset:0;z-index:-1;border-radius:inherit;background:radial-gradient(circle,var(--screen-dot) 1.3px,transparent 1.6px) 50% 50% / 9px 9px;-webkit-mask-image:radial-gradient(ellipse 62% 100% at 50% 50%,transparent 62%,var(--screen-dot) 100%);mask-image:radial-gradient(ellipse 62% 100% at 50% 50%,transparent 62%,var(--screen-dot) 100%)}
    .screen img{width:4.5rem;height:4.5rem}
    .screen span:last-child{font-size:1.875rem;font-weight:200;letter-spacing:-.03em}
    .module{display:flex;flex-direction:column;min-width:0;padding:1.25rem;border-radius:1rem;background:linear-gradient(180deg,var(--module-top),var(--module-bottom)) var(--raised);box-shadow:var(--edge)}
    .card{margin:0;min-width:0;padding:1.25rem 0 0;border:0;background:radial-gradient(circle,color-mix(in srgb,currentColor 35%,transparent) .9px,transparent 1.1px) 0 0 / 5px 2px repeat-x}
    .card+.card{margin-top:1.25rem}
    .head{padding-top:0;background:none}
    h1{font-size:1.75rem;line-height:1.2;font-weight:300;letter-spacing:-.025em;margin:0 0 .75rem;overflow-wrap:anywhere}
    h2,legend{font-size:1.125rem;font-weight:500;margin:0 0 .5rem;padding:0}
    legend{float:left;width:100%}
    legend+*{clear:both}
    h3,.project-section-title,.fieldlabel{font-family:'Geist Mono Variable',ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.75rem;line-height:1rem;font-weight:500;letter-spacing:.04em;color:var(--text-3)}
    h3{margin:1rem 0 .375rem}
    p{margin:.25rem 0}
    .muted{color:var(--text-3);font-size:.875rem}
    .back{font-size:.875rem;color:var(--text-2);margin-top:.75rem}
    .uri{overflow-wrap:anywhere;word-break:break-all;font-family:'Geist Mono Variable',ui-monospace,monospace;color:var(--text)}
    .scopes,.plist{background:var(--well);box-shadow:var(--well-shadow);border-radius:1rem}
    .scopes{list-style:none;margin:0;padding:.25rem .875rem}
    .scope{display:flex;gap:.75rem;align-items:flex-start;padding:.5rem 0;font-size:.9375rem}
    .scope+.scope{background:radial-gradient(circle,color-mix(in srgb,currentColor 35%,transparent) .9px,transparent 1.1px) 0 0 / 5px 2px repeat-x}
    .scope.critical{margin:.25rem -.375rem;padding:.5rem .375rem;border:1px solid var(--warn);border-radius:.625rem;background:color-mix(in srgb,var(--warn) 10%,var(--raised))}
    .label{flex:1;min-width:0;overflow-wrap:anywhere}
    .badge{flex:none;min-width:5.5rem;text-align:center;margin-top:.1rem;font-size:.75rem;font-weight:600;border-radius:999px;padding:.125rem .6rem;border:1px solid var(--line-strong);background:var(--raised);color:var(--text-2)}
    .badge.write{background:var(--text);color:var(--raised);border-color:transparent}
    .badge.crit{background:var(--warn);color:var(--raised);border-color:transparent}
    .notice{margin-top:1rem;padding:.75rem .875rem;border-radius:.875rem;background:var(--hover);color:var(--text-2);font-size:.875rem}
    .tools{display:flex;gap:.5rem;flex-wrap:wrap;margin:.75rem 0 .75rem}
    .modes{margin-top:.5rem}
    [hidden]{display:none!important}
    .effective{margin-top:.5rem;font-size:.9375rem;overflow-wrap:anywhere}
    .effective:empty{display:none}
    .search{flex:1 1 10rem;min-width:0;min-height:2.75rem;font:inherit;color:var(--text);background:var(--well);box-shadow:var(--well-shadow);border:1px solid transparent;border-radius:.75rem;padding:.25rem .75rem}
    .fieldlabel{display:block;margin-bottom:.5rem}
    .namefield{width:100%}
    .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
    .prow{display:flex;align-items:center;gap:.75rem;min-height:2.75rem;padding:.25rem .75rem;cursor:pointer}
    .prow[hidden]{display:none}
    .prow+.prow{border-top:1px solid var(--line)}
    .prow:hover{background:var(--hover)}
    .pitem+.pitem{border-top:1px solid var(--line-strong)}
    .pitem[hidden]{display:none}
    .prow+.subrow{border-top:0;color:var(--text-3);font-size:.875rem;margin-top:-.25rem}
    .summary{font-weight:600;overflow-wrap:anywhere}
    .prow input{flex:none;width:1.25rem;height:1.25rem;accent-color:var(--tick-on)}
    .project-section+.project-section{border-top:1px solid var(--line-strong)}
    .project-section-title{margin:0;padding:.5rem .75rem .25rem}
    .project-text{display:flex;flex:1;min-width:0;align-items:baseline;flex-wrap:wrap;column-gap:.75rem}
    .project-text .pname{flex:1 1 8ch}
    .project-role{color:var(--text-3);font-size:.8rem;max-width:100%;overflow-wrap:anywhere}
    .pname{min-width:0;overflow-wrap:break-word;hyphens:auto}
    .takerow{padding-left:0;font-weight:600}
    .takerow:hover{background:none}
    .mandate{font-size:.9375rem;overflow-wrap:anywhere}
    .warning{margin-top:.75rem;padding:.75rem .875rem;border-radius:.875rem;background:color-mix(in srgb,var(--warn) 10%,var(--raised));border:1px solid var(--warn);font-weight:600;font-size:.9375rem}
    .count{font-size:.875rem;font-weight:600;color:var(--text-2)}
    .msg{flex-basis:100%;margin:0;color:var(--warn);font-weight:600}
    .msg:empty{display:none}
    .bar{position:sticky;bottom:0;display:flex;flex-wrap:wrap;gap:.75rem;margin:.75rem -1.25rem -1.25rem;padding:.75rem 1.25rem calc(1rem + env(safe-area-inset-bottom));border-radius:0 0 1rem 1rem;background:var(--module-bottom);border-top:1px solid var(--line)}
    .btn{font:inherit;font-size:.875rem;font-weight:600;min-height:2.75rem;min-width:2rem;padding:.5rem 1.25rem;border-radius:.75rem;border:1px solid var(--key-rim);background:linear-gradient(180deg,var(--key-top),var(--key-bottom));box-shadow:0 3px 0 var(--key-rim);margin-bottom:3px;color:var(--text);cursor:pointer}
    .btn.small{font-weight:500;padding:.25rem .9rem}
    .btn.primary,.btn.secondary{flex:1 1 0;min-width:fit-content}
    .btn.primary{background:linear-gradient(180deg,var(--primary-top),var(--primary-bottom));color:var(--primary-text);border-color:var(--primary-rim);box-shadow:0 3px 0 var(--primary-rim)}
    .btn:disabled{opacity:.5;cursor:default}
    .btn:hover:not(:disabled){filter:brightness(.97)}
    .btn:active:not(:disabled){transform:translateY(2px);box-shadow:0 1px 0 var(--key-rim)}
    :focus-visible{outline:3px solid var(--text);outline-offset:2px}
    @media (max-width:30rem){.scope{flex-direction:column;gap:.25rem}.badge{min-width:0;padding:.0625rem .6rem}.module{padding:1rem}.bar{margin:.75rem -1rem -1rem;padding-left:1rem;padding-right:1rem}.search{flex-basis:100%}.btn.small{flex:1 1 0}}
    @media (prefers-reduced-motion: no-preference){.btn{transition:filter .15s,transform .15s}}
    """
    static var html: String {
        """
        <!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <meta name="color-scheme" content="light dark">
        <title>Zugriff erlauben</title>
        <style>\(style)</style></head>
        <body><main><div class="device"><div class="screen"><span class="dots" aria-hidden="true"></span><img src="/logo.svg?v=4" alt=""><span>Todolino</span></div><div id="root" class="module"><p class="muted">Wird geladen …</p></div></div></main><script>\(script)</script></body></html>
        """
    }
}
