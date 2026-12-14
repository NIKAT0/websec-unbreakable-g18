// De schermen van Unbreakable. Navigeren gebeurt met het deel na # in de URL.

import { api } from './api.js';
import { currentUser, login, logout, loadUser } from './auth.js';
import { normaliseer, controleer, otp, macData, maakMac, controleerMac } from './crypto.js';

const app = document.getElementById('app');

function escapeHtml(text) {
    return String(text)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function formatDate(value) {
    return new Date(value).toLocaleString('nl-BE', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
}

function showWho() {
    const user = currentUser();
    const who = document.getElementById('who');
    who.innerHTML = user
        ? `Je bent <strong>${escapeHtml(user)}</strong> (<a href="#" id="afmelden">afmelden</a>)`
        : '';
    const link = document.getElementById('afmelden');
    if (link) {
        link.addEventListener('click', (event) => {
            event.preventDefault();
            logout();
        });
    }
}

// ------------------------------------------------------------------ naam kiezen

function renderLogin() {
    const user = currentUser();
    app.innerHTML = `
        <div class="text-center mb-5">
            <h1 class="display-4">Unbreakable</h1>
            <p class="lead">Berichten die niemand anders kan lezen. Dat is toch de bedoeling.</p>
        </div>
        <div class="row justify-content-center">
            <div class="col-md-5 text-center">
                ${user
                    ? `<p>Je bent aangemeld als <strong>${escapeHtml(user)}</strong>.</p>
                       <a href="#/inbox" class="btn btn-primary">Naar je inbox</a>
                       <button id="logout" class="btn btn-outline-secondary">Afmelden</button>`
                    : `<p>Meld je aan met je account om je berichten te lezen.</p>
                       <button id="login" class="btn btn-primary btn-lg">Aanmelden</button>`}
            </div>
        </div>`;

    const loginBtn = document.getElementById('login');
    if (loginBtn) {
        loginBtn.addEventListener('click', () => login());
    }
    const logoutBtn = document.getElementById('logout');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => logout());
    }
}

// ------------------------------------------------------------------ inbox

async function renderInbox(params) {
    const user = currentUser();
    const q = params.get('q') || '';
    const from = params.get('from') || '';

    const all = await api.inbox();
    const sent = await api.sent();
    const senders = [...new Set(all.map(m => m.sender))].sort();
    const found = q ? await api.search(q) : all;
    const messages = found.filter(m => !from || m.sender === from);

    app.innerHTML = `
        <h1>Inbox van ${escapeHtml(user)}</h1>
        <p>
            <a href="#/nieuw" class="btn btn-primary">Nieuw bericht</a>
            <button id="export" class="btn btn-outline-secondary">Exporteer als JSON</button>
        </p>
        <form id="filter" class="mb-3">
            <div class="form-row align-items-end">
                <div class="col-auto">
                    <label for="from">Van</label>
                    <select id="from" class="form-control">
                        <option value="">Iedereen</option>
                        ${senders.map(s => `<option value="${escapeHtml(s)}" ${s === from ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                    </select>
                </div>
                <div class="col-auto">
                    <label for="q">Zoeken</label>
                    <input id="q" class="form-control" value="${escapeHtml(q)}" />
                </div>
                <div class="col-auto">
                    <button type="submit" class="btn btn-secondary">Filter</button>
                </div>
            </div>
        </form>
        <p id="searched"></p>
        <div id="list"></div>
        <h2 class="h4 mt-5">Verzonden</h2>
        <p class="text-muted">Je ziet niet wat erin staat (lezen mag enkel de ontvanger), maar je kan het wel verwijderen.</p>
        <div id="sent"></div>`;

    if (q) {
        // .text() i.p.v. .html(): de zoekterm wordt getoond, nooit als HTML uitgevoerd (XSS).
        window.jQuery('#searched').text('Je zocht naar: ' + q);
    }

    const rows = messages.map(m => `
        <tr>
            <td>${escapeHtml(m.sender)}</td>
            <td><a href="#/bericht/${m.id}">${escapeHtml(m.subject)}</a></td>
            <td>${formatDate(m.sentAt)}</td>
        </tr>`).join('');

    document.getElementById('list').innerHTML = messages.length
        ? `<table class="table">
               <thead><tr><th>Van</th><th>Onderwerp</th><th>Verzonden</th></tr></thead>
               <tbody>${rows}</tbody>
           </table>`
        : '<p class="text-muted">Geen berichten.</p>';

    const sentRows = sent.map(m => `
        <tr>
            <td>${escapeHtml(m.recipient)}</td>
            <td>${escapeHtml(m.subject)}</td>
            <td>${formatDate(m.sentAt)}</td>
            <td><button class="btn btn-sm btn-outline-danger" data-delete="${Number(m.id)}">Verwijderen</button></td>
        </tr>`).join('');

    document.getElementById('sent').innerHTML = sent.length
        ? `<table class="table">
               <thead><tr><th>Aan</th><th>Onderwerp</th><th>Verzonden</th><th></th></tr></thead>
               <tbody>${sentRows}</tbody>
           </table>`
        : '<p class="text-muted">Nog niets verzonden.</p>';

    document.querySelectorAll('[data-delete]').forEach(button => {
        button.addEventListener('click', async () => {
            if (!confirm('Ben je zeker dat je dit bericht wil verwijderen?')) {
                return;
            }
            try {
                await api.remove(button.dataset.delete);
                route();
            } catch (error) {
                alert('Verwijderen lukt niet: ' + error.message);
            }
        });
    });

    document.getElementById('filter').addEventListener('submit', (event) => {
        event.preventDefault();
        const next = new URLSearchParams();
        const newQ = document.getElementById('q').value;
        const newFrom = document.getElementById('from').value;
        if (newQ) next.set('q', newQ);
        if (newFrom) next.set('from', newFrom);
        location.hash = '#/inbox' + (next.toString() ? '?' + next.toString() : '');
    });

    document.getElementById('export').addEventListener('click', async () => {
        const data = await api.exportJson();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'inbox.json';
        link.click();
        URL.revokeObjectURL(link.href);
    });
}

// ------------------------------------------------------------------ bericht lezen

async function renderMessage(id) {
    const m = await api.message(id);

    app.innerHTML = `
        <h1>${escapeHtml(m.subject)}</h1>
        <dl class="row">
            <dt class="col-sm-2">Van</dt><dd class="col-sm-10">${escapeHtml(m.sender)}</dd>
            <dt class="col-sm-2">Aan</dt><dd class="col-sm-10">${escapeHtml(m.recipient)}</dd>
            <dt class="col-sm-2">Verzonden</dt><dd class="col-sm-10">${formatDate(m.sentAt)}</dd>
        </dl>
        <div class="card mb-3"><div class="card-body message-body" id="body"></div></div>
        <div class="form-inline mb-3">
            <input id="key" type="password" class="form-control mr-2" placeholder="Sleutel van lijn ${Number(m.keyLine)}" autocomplete="off" />
            <input id="hmackey" type="password" class="form-control mr-2" placeholder="HMAC-sleutel" autocomplete="off" />
            <button id="decrypt" class="btn btn-primary">Ontsleutelen</button>
        </div>
        <div id="integrity"></div>
        <p>
            <button id="delete" class="btn btn-outline-danger">Verwijderen</button>
            <a href="#/inbox" class="btn btn-link">Terug naar je inbox</a>
        </p>`;

    document.getElementById('body').textContent = m.body;

    document.getElementById('decrypt').addEventListener('click', async () => {
        const sleutel = normaliseer(document.getElementById('key').value);
        const fout = controleer(m.body, sleutel);
        if (fout) {
            alert(fout);
            return;
        }
        // Eerst de integriteit: een gewijzigd bericht wordt niet ontsleuteld.
        const integrity = document.getElementById('integrity');
        const ok = await controleerMac(document.getElementById('hmackey').value, macData(m.keyLine, m.body), m.mac || '');
        if (!ok) {
            integrity.className = 'alert alert-danger';
            integrity.textContent = 'MAC ongeldig: dit bericht is gewijzigd, of de HMAC-sleutel is fout. Het wordt niet ontsleuteld.';
            document.getElementById('body').textContent = m.body;
            return;
        }
        integrity.className = 'alert alert-success';
        integrity.textContent = 'MAC geldig: het bericht is niet gewijzigd.';
        document.getElementById('body').textContent = otp(m.body, sleutel, -1).replaceAll('_', ' ');
    });

    document.getElementById('delete').addEventListener('click', async () => {
        if (confirm('Ben je zeker dat je dit bericht wil verwijderen?')) {
            try {
                await api.remove(id);
                location.hash = '#/inbox';
            } catch (error) {
                // De PDP weigert: enkel de afzender mag verwijderen (403).
                alert('Verwijderen mag niet: enkel de afzender kan dit bericht verwijderen. (' + error.message + ')');
            }
        }
    });
}

// ------------------------------------------------------------------ bericht versturen

async function renderNew() {
    const users = await api.users();

    app.innerHTML = `
        <h1>Nieuw bericht</h1>
        <p class="text-muted">Van: ${escapeHtml(currentUser())}</p>
        <div class="row">
            <div class="col-md-8">
                <form id="compose">
                    <div class="form-group">
                        <label for="recipient">Aan</label>
                        <input id="recipient" class="form-control" list="known-users" autocomplete="off"
                               required minlength="2" maxlength="40" />
                        <datalist id="known-users">
                            ${users.map(u => `<option value="${escapeHtml(u)}"></option>`).join('')}
                        </datalist>
                    </div>
                    <div class="form-group">
                        <label for="subject">Onderwerp</label>
                        <input id="subject" class="form-control" required maxlength="100" />
                    </div>
                    <div class="form-group">
                        <label for="text">Bericht</label>
                        <textarea id="text" class="form-control" rows="3" required maxlength="40"></textarea>
                    </div>
                    <div class="form-group">
                        <label for="keyline">Lijn in het codeboek</label>
                        <input id="keyline" type="number" class="form-control" required min="1" max="50" />
                    </div>
                    <div class="form-group">
                        <label for="key">Sleutel (de lijn zelf, 40 tekens)</label>
                        <input id="key" type="password" class="form-control" required autocomplete="off" />
                    </div>
                    <div class="form-group">
                        <label for="hmackey">HMAC-sleutel (apart van het codeboek)</label>
                        <input id="hmackey" type="password" class="form-control" required autocomplete="off" />
                    </div>
                    <button type="submit" class="btn btn-primary">Versturen</button>
                    <a href="#/inbox" class="btn btn-link">Annuleren</a>
                </form>
            </div>
        </div>`;

    document.getElementById('compose').addEventListener('submit', async (event) => {
        event.preventDefault();
        const bericht = normaliseer(document.getElementById('text').value);
        const sleutel = normaliseer(document.getElementById('key').value);
        const fout = controleer(bericht, sleutel);
        if (fout) {
            alert(fout);
            return;
        }
        const ciphertext = otp(bericht, sleutel, 1);
        const keyLine = Number(document.getElementById('keyline').value);
        try {
            await api.send({
                recipient: document.getElementById('recipient').value.trim(),
                subject: document.getElementById('subject').value,
                body: ciphertext,
                keyLine: keyLine,
                mac: await maakMac(document.getElementById('hmackey').value, macData(keyLine, ciphertext)),
            });
        } catch (error) {
            // Bijvoorbeeld: deze lijn van het codeboek is in dit gesprek al gebruikt.
            // Het formulier blijft staan, zodat je enkel de lijn hoeft aan te passen.
            alert(error.message);
            return;
        }
        location.hash = '#/inbox';
    });
}

// ------------------------------------------------------------------ over

function renderAbout() {
    app.innerHTML = `
        <h1>Over Unbreakable</h1>
        <p>Unbreakable is een berichtenapp. Je stuurt een bericht naar iemand, en enkel die persoon kan het lezen.
           Dat is tenminste het doel.</p>
        <p>Deze versie is de starter app van het vak Cyber Security Advanced aan AP Hogeschool.
           Ze werkt, maar is nog helemaal niet veilig. Doorheen het semester maken jullie ze beter.</p>
        <p>De app bestaat uit twee delen: deze single page app in je browser, en een API op de server.
           Bekijk de developer tools van je browser om te zien wat er over en weer gaat.</p>
        <p class="text-danger">Gebruik deze app enkel in je eigen labomgeving en nooit met echte gegevens.</p>`;
}

// ------------------------------------------------------------------ navigatie

async function route() {
    showWho();

    const [path, query] = (location.hash || '#/').slice(1).split('?');
    const params = new URLSearchParams(query || '');

    try {
        if (path === '/' || path === '') {
            return renderLogin();
        }
        if (path === '/over') {
            return renderAbout();
        }
        if (!currentUser()) {
            location.hash = '#/';
            return;
        }
        if (path === '/inbox') {
            return await renderInbox(params);
        }
        if (path === '/nieuw') {
            return await renderNew();
        }
        const match = path.match(/^\/bericht\/(\d+)$/);
        if (match) {
            return await renderMessage(match[1]);
        }
        app.innerHTML = '<p>Deze pagina bestaat niet.</p>';
    } catch (error) {
        app.innerHTML = `<div class="alert alert-danger">Er liep iets mis: ${escapeHtml(error.message)}</div>`;
    }
}

window.addEventListener('hashchange', route);
loadUser().then(route);
