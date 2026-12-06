#!/usr/bin/env node
// CheckR-Prüfstand: erzeugt nachgestellte Kürzungsschreiben (faelle.jsonl).
// Aufruf: node erzeugen.mjs   (deterministisch, fester Seed)
// Alle Fälle sind erfunden. Keine echten Personen, Patienten, Versicherer oder Behörden.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const WISSEN = path.join(DIR, '..', 'wissen');
const SEED = 20261130;
const ANZAHL = 700;

// ---------------------------------------------------------------- Wissensbasis
function lies(f) {
  return fs.readFileSync(path.join(WISSEN, f), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
}
const ALLE = {};
for (const f of fs.readdirSync(WISSEN).filter((f) => f.endsWith('.jsonl'))) for (const o of lies(f)) ALLE[o.id] = o;
const EINW = {};
for (const e of lies('einwaende.jsonl')) EINW[e.id] = e;

function belegeVon(eid) {
  const s = [];
  for (const g of EINW[eid].gegenargumente || []) for (const b of g.belege || []) s.push(b);
  for (const t of EINW[eid].textbaustein_ids || []) s.push(t);
  return s;
}
// nur vorhandene, nicht "unsicher" markierte ids, ohne Dubletten
function sauber(ids) {
  const out = [];
  for (const id of ids) {
    if (!ALLE[id]) throw new Error('Unbekannte id im Generator: ' + id);
    if (ALLE[id].sicherheit === 'unsicher') continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

// ---------------------------------------------------------------- Zufall
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const chance = (p) => rnd() < p;
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
function wpick(obj) { // {key: weight}
  const ks = Object.keys(obj); let s = 0; for (const k of ks) s += obj[k];
  let r = rnd() * s; for (const k of ks) { r -= obj[k]; if (r < 0) return k; } return ks[ks.length - 1];
}

// ---------------------------------------------------------------- Format
const r2 = (x) => Math.round(x * 100 + Number.EPSILON) / 100;
let WAEHRUNG = '€';
function eur(x) { return eurFest(x) + ' ' + WAEHRUNG; }
function eurFest(x) { const [g, d] = r2(x).toFixed(2).split('.'); return g.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d; }
const fk = (f) => (Number.isInteger(f * 10) ? f.toFixed(1) : f.toFixed(2)).replace('.', ',');
function dstr(d) { return String(d.getUTCDate()).padStart(2, '0') + '.' + String(d.getUTCMonth() + 1).padStart(2, '0') + '.' + d.getUTCFullYear(); }
const tag = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const plusTage = (d, n) => new Date(d.getTime() + n * 86400000);
function zwischen(a, b) { return new Date(a.getTime() + Math.floor(rnd() * (b.getTime() - a.getTime()))); }

// ---------------------------------------------------------------- Gebühren
// Amtliche Punktzahlen und Punktwerte aus ../wissen/gebuehren.jsonl (GOZ Anlage 1, GOÄ Anlage).
// Gebühr je Leistung = Punktzahl × Punktwert × Faktor, einmal auf Cent gerundet (kaufmännisch);
// Betrag der Position = Gebühr je Leistung × Anzahl. Analognummern („a“) tragen die Punktzahl
// der Nummer, nach der sie entsprechend berechnet werden (§ 6 Abs. 1 GOZ).
const GEB = {};
for (const g of lies('gebuehren.jsonl')) if (g.art === 'gebuehr') GEB[`${g.verzeichnis} ${g.nummer}`] = g;
// exakte Rechnung in ganzen Zahlen: Punktwert in 1/100000 Cent, Faktor in Hundertsteln
function gebuehrCent(punktzahl, punktwertCent, faktor) {
  const pw = BigInt(Math.round(punktwertCent * 100000));
  const f = BigInt(Math.round(faktor * 100));
  const n = BigInt(punktzahl) * pw * f; // Einheit: 1/10^7 Cent
  let q = n / 10000000n; const r = n % 10000000n;
  if (2n * r >= 10000000n) q += 1n;
  return Number(q);
}
function hoechstsatz(g) {
  if (g.verzeichnis === 'GOZ') return 3.5;
  const m = /bis (?:höchstens )?(\d+),(\d+)-fach/.exec(g.gebuehrenrahmen || '');
  if (!m) throw new Error('Gebührenrahmen unbekannt: ' + g.id);
  return Number(`${m[1]}.${m[2]}`);
}
function gebEintrag(nr) {
  const g = GEB[basis(nr)];
  if (!g) throw new Error('Nummer fehlt in gebuehren.jsonl: ' + nr);
  if (g.punktzahl === null || g.punktzahl === undefined) throw new Error('Keine amtliche Punktzahl (analog/frei, nicht verwendbar): ' + nr);
  return g;
}
// Alte Arbeitswerte des Generators. Sie dienen NUR noch dazu, die frühere Zufallsfolge zu erhalten
// (Entscheidung „kleine Rechnung ergänzen“ in baueFall), damit ids, Einwände und Erwartungen gleich bleiben.
// In keinen Betrag gehen sie ein.
const PW_ALT = { GOZ: 0.0562421, 'GOÄ': 0.0582873 };
const PKT_ALT = {
  'GOZ 0010': 100, 'GOZ 0030': 200, 'GOZ 0040': 250, 'GOZ 0050': 120, 'GOZ 0060': 260, 'GOZ 0065': 80, 'GOZ 0070': 50,
  'GOZ 0090': 60, 'GOZ 0100': 70, 'GOZ 0110': 400, 'GOZ 0510': 750, 'GOZ 0530': 2200, 'GOZ 1040': 28, 'GOZ 2000': 90,
  'GOZ 2030': 65, 'GOZ 2060': 532, 'GOZ 2080': 566, 'GOZ 2100': 739, 'GOZ 2110': 531, 'GOZ 2120': 1067, 'GOZ 2160': 1450,
  'GOZ 2170': 1720, 'GOZ 2180': 166, 'GOZ 2197': 130, 'GOZ 2210': 1678, 'GOZ 2220': 2063, 'GOZ 2260': 160, 'GOZ 2270': 270,
  'GOZ 2290': 90, 'GOZ 2300': 160, 'GOZ 2360': 87, 'GOZ 2390': 87, 'GOZ 2400': 70, 'GOZ 2410': 392, 'GOZ 2440': 258,
  'GOZ 3000': 70, 'GOZ 3010': 110, 'GOZ 3030': 450, 'GOZ 3050': 40, 'GOZ 3230': 300, 'GOZ 3290': 70, 'GOZ 4000': 160,
  'GOZ 4005': 80, 'GOZ 4070': 100, 'GOZ 4090': 180, 'GOZ 4100': 275, 'GOZ 4110': 80, 'GOZ 4138': 220, 'GOZ 5000': 1478,
  'GOZ 5010': 1830, 'GOZ 5070': 400, 'GOZ 6000': 180, 'GOZ 6010': 270, 'GOZ 6100': 165, 'GOZ 7010': 1000, 'GOZ 8000': 290,
  'GOZ 8010': 140, 'GOZ 9000': 410, 'GOZ 9010': 1545, 'GOZ 9040': 680, 'GOZ 9090': 350, 'GOZ 9100': 2694,
  'GOÄ 1': 80, 'GOÄ 5': 80, 'GOÄ 491': 121, 'GOÄ 5000': 50, 'GOÄ 5004': 400, 'GOÄ 5298': 12.5, 'GOÄ 5370': 2000, 'GOÄ 383': 48,
};
function basis(nr) { return nr.replace(/a$/, ''); }
// Gebühr je Leistung in Euro (amtlich). vereinbarung=true erlaubt Faktoren über dem Höchstsatz (§ 2 GOZ).
function einzel(nr, f, vereinbarung = false) {
  const g = gebEintrag(nr);
  if (g.nur_einfacher_satz && f !== 1) throw new Error(`${nr}: nur einfacher Satz berechnungsfähig (Faktor ${f})`);
  if (f > hoechstsatz(g) + 1e-9 && !vereinbarung) throw new Error(`${nr}: Faktor ${f} über dem Höchstsatz ${hoechstsatz(g)}`);
  return gebuehrCent(g.punktzahl, g.punktwert_cent, f) / 100;
}
function einzelAlt(nr, f) { return r2(PKT_ALT[basis(nr)] * PW_ALT[nr.startsWith('GOÄ') ? 'GOÄ' : 'GOZ'] * f); }
function pos(nr, f, anzahl = 1, extra = {}) {
  const ver = /Vereinbarung/.test(extra.begruendung || '');
  const p = { nr, faktor: f, anzahl, betrag: r2(einzel(nr, f, ver) * anzahl), ...extra };
  Object.defineProperty(p, 'alt', { value: r2(einzelAlt(nr, f) * anzahl), enumerable: false });
  return p;
}
function sach(nr, betrag, extra = {}) {
  const p = { nr, faktor: null, anzahl: 1, betrag: r2(betrag), ...extra };
  Object.defineProperty(p, 'alt', { value: p.betrag, enumerable: false });
  return p;
}
const differenz = (p, f2) => r2(p.betrag - einzel(p.nr, f2) * p.anzahl);
const summe = (ps) => r2(ps.reduce((s, p) => s + p.betrag, 0));

// ---------------------------------------------------------------- Zähne
const SZ = [14, 15, 16, 17, 24, 25, 26, 27, 34, 35, 36, 37, 44, 45, 46, 47];
const MOLAR = [16, 17, 26, 27, 36, 37, 46, 47];
const FZ = [11, 12, 13, 21, 22, 23, 31, 32, 33, 41, 42, 43];
const ALLZ = [...SZ, ...FZ];
const quad = (z) => Math.floor(z / 10);
function andereZaehne(n, pool = ALLZ) { return shuffle([...pool]).slice(0, n).sort((a, b) => a - b); }

// ---------------------------------------------------------------- Wortschatz
function V(ctx) {
  const bh = ctx.kt === 'Beihilfe';
  const anPat = ctx.adressat === 'patient';
  return {
    ef: bh ? 'beihilfefähig' : 'erstattungsfähig',
    nef: bh ? 'nicht beihilfefähig' : 'nicht erstattungsfähig',
    person: bh ? pick(['die beihilfeberechtigte Person', 'Sie', 'die berücksichtigungsfähige Person'])
      : anPat ? pick(['Sie', 'die versicherte Person']) : pick(['Ihr Patient', 'die versicherte Person', 'unser Versicherungsnehmer']),
    personDat: bh ? pick(['der beihilfeberechtigten Person', 'Ihnen']) : anPat ? pick(['Ihnen', 'der versicherten Person']) : pick(['Ihrem Patienten', 'der versicherten Person']),
    rechnung: anPat ? pick(['die Rechnung Ihres Zahnarztes', 'die zahnärztliche Rechnung', 'die eingereichte Rechnung', 'die Liquidation Ihrer Zahnarztpraxis'])
      : pick(['Ihre Rechnung', 'Ihre Liquidation', 'die von Ihnen erstellte Rechnung']),
    praxis: anPat ? pick(['Ihr Zahnarzt', 'die behandelnde Praxis', 'Ihre Zahnärztin bzw. Ihr Zahnarzt']) : 'Sie',
    berater: bh ? pick(['die Festsetzungsstelle', 'die Beihilfestelle', 'wir'])
      : pick(['unser beratender Zahnarzt', 'unser zahnärztlicher Beratungsdienst', 'die zahnmedizinische Fachabteilung', 'unsere Leistungsprüfung', 'der von uns hinzugezogene Gutachter']),
    wir: bh ? pick(['Die Beihilfestelle', 'Die Festsetzungsstelle', 'Wir']) : pick(['Wir', 'Wir', 'Unser Haus']),
  };
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Rechtsgrundlage Schwellenwert je Land (nur § aus recht.jsonl)
const BH_SCHWELLE_NORM = { Bund: '§ 6 Abs. 5 BBhV', NRW: '§ 3 Abs. 1 BVO NRW', Bayern: '§ 7 Abs. 1 BayBhV', BW: '§ 5 Abs. 3 BVO BW' };
const BH_KEY = { Bund: 'BUND', NRW: 'NRW', Bayern: 'BY', BW: 'BW' };

// ---------------------------------------------------------------- Faktorgründe
const FAKTOR_LEISTUNGEN = [
  { nr: 'GOZ 2080', z: SZ, name: 'Kompositfüllung zweiflächig', gr: ['Kavität reicht distal bis unter den Gingivarand, starke Papillenblutung, Trockenlegung nur mit Retraktionsfaden möglich', 'Entfernung einer tief reichenden alten Füllung, Schmelzrisse an der Restzahnsubstanz', 'sehr enger Kontakt zum Nachbarzahn, zusätzliche Separation erforderlich'] },
  { nr: 'GOZ 2100', z: SZ, name: 'Kompositfüllung dreiflächig', gr: ['subgingival reichende Kavität mesial und distal, erschwerte Trockenlegung bei starkem Speichelfluss', 'Entfernung einer alten Amalgamfüllung mit Unterfüllung, sehr dünne Restwände', 'eingeschränkte Mundöffnung nach Kiefergelenksbeschwerden, häufige Pausen nötig'] },
  { nr: 'GOZ 2120', z: SZ, name: 'Kompositfüllung mehr als dreiflächig', gr: ['Höckerersatz bei frakturiertem Zahn, Kavität bis unter das Zahnfleisch, Papillenblutung', 'Mehrfarbentechnik zur Anpassung an stark verfärbte Nachbarzähne', 'ausgeprägter Würgereiz, Behandlung mehrfach unterbrochen'] },
  { nr: 'GOZ 2210', z: ALLZ, name: 'Vollkrone (Hohlkehl-/Stufenpräparation)', gr: ['kurze klinische Krone mit geringer Retention, zusätzliche Retentionsrillen präpariert', 'Pfeiler stark gekippt, Präparation zur Einschubrichtung deutlich erschwert', 'ausgeprägter Würgereiz, Abformung zweimal wiederholt'] },
  { nr: 'GOZ 2410', z: MOLAR, n: [3, 4], name: 'Aufbereitung des Wurzelkanals', gr: ['stark gekrümmte und teilweise obliterierte Kanäle, Aufbereitung in drei Sitzungen', 'Dentikel im Pulpakavum, Kanaleingänge verlegt', 'vier Kanäle mit Zusammenfluss im apikalen Drittel, wiederholte Längenkontrolle'] },
  { nr: 'GOZ 3030', z: [38, 48, 28, 18], name: 'Entfernung eines Zahnes durch Osteotomie', gr: ['tief verlagerter Zahn in unmittelbarer Nähe zum Nervkanal', 'Patientin unter Gerinnungshemmern, verlängerte Blutstillung erforderlich', 'ankylosierter Zahn, Teilung in mehrere Fragmente nötig'] },
  { nr: 'GOZ 0010', z: null, name: 'Eingehende Untersuchung', gr: ['Erstuntersuchung mit umfangreicher Anamnese bei mehreren Allgemeinerkrankungen', 'sehr umfangreicher Befund bei neun Kronen, drei Brücken und mehreren Lockerungsgraden'] },
  { nr: 'GOZ 5010', z: [35, 37, 45, 47, 15, 17, 25, 27], name: 'Brückenanker (Vollkrone)', gr: ['divergierende Pfeiler, Parallelisierung nur mit erheblichem Substanzabtrag möglich', 'ungünstige parodontale Verhältnisse an beiden Pfeilerzähnen, zusätzliche Einproben'] },
  { nr: 'GOZ 9010', z: [36, 46, 35, 45, 16, 26], name: 'Implantatinsertion', gr: ['sehr harter, kompakter Knochen, Aufbereitung in zusätzlichen Schritten', 'geringer Abstand zum Nervkanal, Bohrung unter wiederholter Messkontrolle'] },
  { nr: 'GOZ 2160', z: SZ, name: 'Einlagefüllung zweiflächig', gr: ['Ausblocken tiefer Unterschnitte und Abstützen dünner Kavitätenwände', 'individuelle Farbcharakterisierung bei auffällig gefärbten Nachbarzähnen'] },
];
const FORMEL = ['erhöhter Zeitaufwand', 'schwierige Behandlung', 'überdurchschnittlicher Schwierigkeitsgrad', 'besondere Umstände bei der Ausführung', 'erhöhter Aufwand', 'schwierige Verhältnisse', 'Zeitaufwand und Schwierigkeit überdurchschnittlich', 'aufwendige Behandlung'];
const KNAPP = ['Blutung', 'Würgereiz', 'enge Verhältnisse', 'Speichelfluss', 'Zugang erschwert'];
const FAKTOREN = [2.5, 2.8, 3.0, 3.2, 3.5, 3.5];

function faktorLeistung() {
  const L = pick(FAKTOR_LEISTUNGEN);
  const f = pick(FAKTOREN);
  const zahn = L.z ? pick(L.z) : null;
  const anz = L.n ? pick(L.n) : 1;
  return { L, f, zahn, anz };
}
const zTxt = (z) => (z ? ` (Zahn ${z})` : '');

// ---------------------------------------------------------------- Szenarien
// Jedes Szenario liefert: eid(s), positionen, kuerzung, absatz (Begründung des Kostenträgers),
// empfehlung, kern, kurz (Satzteil für Mehrfachschreiben), belege, kontext, tags, schwer, ganz (ganzer Anspruch)

const S = {};

// --- Faktor > 2,3: Begründung (PKV/Zusatz) bzw. Schwellenwert (Beihilfe)
function faktorFall(ctx, eid) {
  const w = V(ctx);
  const { L, f, zahn, anz } = faktorLeistung();
  const variante = wpick({ konkret: 64, formel: 16, knapp: 20 });
  const beg = variante === 'konkret' ? pick(L.gr) : variante === 'formel' ? pick(FORMEL) : pick(KNAPP);
  const p = pos(L.nr, f, anz, { zahn, begruendung: beg });
  const kz = differenz(p, 2.3);
  const nr = L.nr;
  const bh = ctx.kt === 'Beihilfe';
  const norm = bh ? BH_SCHWELLE_NORM[ctx.land] : '§ 5 Abs. 2 GOZ';
  const A = [
    () => `Für ${nr}${zTxt(zahn)} wurde der ${fk(f)}-fache Satz berechnet. Die angegebene Begründung „${beg}“ lässt nicht erkennen, worin die besonderen Schwierigkeiten gerade bei ${w.personDat} lagen. ${bh ? 'Als angemessen' : 'Als erstattungsfähig'} haben wir daher den 2,3-fachen Satz berücksichtigt.`,
    () => `Eine Überschreitung des Schwellenwertes setzt nach § 5 Abs. 2 GOZ besondere Umstände voraus, die in der Rechnung verständlich und nachvollziehbar zu begründen sind (§ 10 Abs. 3 GOZ). Die Angabe „${beg}“ zu ${nr} genügt dem nach Auffassung ${bh ? 'der Festsetzungsstelle' : 'unseres zahnärztlichen Beratungsdienstes'} nicht.`,
    () => `${cap(w.berater)} ${w.berater === 'wir' ? 'haben' : 'hat'} die Position ${nr} geprüft. Die Begründung „${beg}“ ist allgemein gehalten und nicht auf den Einzelfall bezogen. Der über dem 2,3-fachen Satz liegende Betrag ist deshalb ${w.nef}.`,
    () => `Bei ${nr}${zTxt(zahn)} ist der Steigerungssatz von ${fk(f)} nicht ausreichend begründet („${beg}“). Ohne patientenbezogene Besonderheiten legen wir den Schwellenwert von 2,3 zugrunde${bh ? ` (${norm})` : ''}.`,
    () => `Die Gebühr nach ${nr} wurde mit Faktor ${fk(f)} berechnet. Eine Begründung, die nur Bemessungskriterien nennt („${beg}“), reicht für eine Überschreitung des Schwellenwerts nicht aus. Wir haben auf den 2,3-fachen Satz gekürzt.`,
    () => `Nach Prüfung durch ${w.berater === 'wir' ? 'uns' : w.berater} ist die Begründung zu ${nr} („${beg}“) nicht geeignet, einen Faktor von ${fk(f)} zu rechtfertigen. ${bh ? `Beihilfefähig ist nach ${norm} der Betrag bis zum Schwellenwert.` : 'Wir erstatten bis zum Schwellenwert.'}`,
  ];
  const absatz = pick(A)();
  let empf, kern, kontext, extra = [];
  if (variante === 'konkret') {
    empf = 'widersprechen';
    kontext = `Rechnung und Dokumentation nennen zu ${nr} einen konkreten Befund: ${beg}.`;
    kern = `Die Begründung zu ${nr} ist konkret und patientenbezogen; der Faktor ${fk(f)} ist nach § 5 Abs. 2 GOZ zulässig, die Begründung ist nach § 10 Abs. 3 GOZ näher zu erläutern und der Kürzung zu widersprechen.`;
  } else if (variante === 'formel') {
    empf = 'korrigieren';
    kontext = chance(0.5) ? `Die Dokumentation zu ${nr} enthält keine besonderen Befunde.` : `Die Rechnung nennt nur „${beg}“; die Dokumentation vermerkt keine weiteren Erschwernisse.`;
    kern = `Die Begründung „${beg}“ wiederholt nur Bemessungskriterien; der Einwand ist berechtigt, die Rechnung zu ${nr} ist auf 2,3 zu korrigieren, sofern die Dokumentation keinen konkreten patientenbezogenen Grund hergibt.`;
    extra = ['T-KORREKTUR-ALLGEMEIN'];
  } else {
    empf = 'pruefen';
    kontext = `Die Rechnung nennt zu ${nr} nur das Stichwort „${beg}“; die Dokumentation ist noch nicht ausgewertet.`;
    kern = `Das Stichwort „${beg}“ deutet auf einen patientenbezogenen Grund hin, ist aber knapp; anhand der Dokumentation prüfen und den konkreten Grund nach § 10 Abs. 3 GOZ erläutern, sonst auf 2,3 korrigieren.`;
    extra = ['F-ZA-10-3'];
  }
  let belege = belegeVon(eid);
  if (bh) {
    const bhid = `BH-${BH_KEY[ctx.land]}-SCHWELLENWERT`;
    belege = [...belege, bhid, ...(ALLE[bhid].recht_ids || []), 'T-EINLEITUNG-BEIHILFE'];
  }
  return {
    eids: [eid], positionen: [p], kuerzung: kz, absatz, empfehlung: empf, kern, belege: [...belege, ...extra], kontext,
    kurz: `${nr} Faktor ${fk(f)} (${variante === 'konkret' ? 'Begründung konkret, widersprechen' : variante === 'formel' ? 'Begründung formelhaft, korrigieren' : 'Begründung knapp, prüfen'})`,
    tags: ['faktor', 'begruendung', variante], schwer: variante === 'knapp' ? 'mittel' : 'leicht',
  };
}
S['E-FAKTOR-BEGRUENDUNG'] = (ctx) => faktorFall(ctx, 'E-FAKTOR-BEGRUENDUNG');
S['E-BH-SCHWELLENWERT'] = (ctx) => faktorFall(ctx, 'E-BH-SCHWELLENWERT');

// --- Faktor pauschal abgelehnt
S['E-FAKTOR-PAUSCHAL'] = (ctx) => {
  const w = V(ctx);
  const { L, f, zahn, anz } = faktorLeistung();
  const beg = pick(L.gr);
  const p = pos(L.nr, f, anz, { zahn, begruendung: beg });
  const kz = differenz(p, 2.3);
  const tarif = ctx.kt !== 'Beihilfe' && chance(0.25);
  const A = tarif ? [
    () => `Nach Ihrem Tarif sind zahnärztliche Gebühren bis zum 2,3-fachen Satz der GOZ erstattungsfähig. Die Mehrkosten aus dem Faktor ${fk(f)} bei ${L.nr} können wir daher nicht übernehmen.`,
    () => `Die Tarifbedingungen begrenzen die Erstattung auf den Schwellenwert. Für ${L.nr}${zTxt(zahn)} erstatten wir deshalb den 2,3-fachen Satz; eine Begründung des höheren Faktors ändert daran nichts.`,
  ] : [
    () => `Ein Steigerungssatz über dem 2,3-fachen ist für die Leistung nach ${L.nr} grundsätzlich ${w.nef}. Wir haben den Betrag entsprechend angepasst.`,
    () => `Für Leistungen wie ${L.nr} (${L.name}) erkennen wir generell nur den Schwellenwert an. Der Faktor ${fk(f)} wurde daher auf 2,3 zurückgeführt.`,
    () => `${w.wir} ${w.wir === 'Wir' ? 'erkennen' : 'erkennt'} bei ${L.nr} unabhängig von der angegebenen Begründung höchstens den 2,3-fachen Satz an, da es sich um eine Routineleistung handelt.`,
    () => `Die Berechnung von ${L.nr} mit dem ${fk(f)}-fachen Satz ist nach unserer ständigen Praxis nicht ${w.ef}; ${w.ef} ist der Regelsatz von 2,3.`,
  ];
  const tb = tarif ? ['E-FAKTOR-PAUSCHAL', 'E-TARIF-AUSSCHLUSS'] : ['E-FAKTOR-PAUSCHAL'];
  return {
    eids: tb, positionen: [p], kuerzung: kz, absatz: pick(A)(),
    empfehlung: tarif ? 'patient_informieren' : 'widersprechen',
    kern: tarif ? `Die Begrenzung auf 2,3 ergibt sich aus dem Tarif und berührt den Honoraranspruch nicht; den Patienten informieren, dass er die Differenz zu ${L.nr} selbst trägt.`
      : `Ein pauschaler Ausschluss von Faktoren über 2,3 hat in der GOZ keine Grundlage; bei vorhandener patientenbezogener Begründung zu ${L.nr} ist der Faktor nach § 5 Abs. 2 GOZ zulässig, daher widersprechen.`,
    kurz: `${L.nr} pauschal auf 2,3 (${tarif ? 'Tarifgrenze, Patient informieren' : 'pauschal, widersprechen'})`,
    belege: tarif ? [...belegeVon('E-FAKTOR-PAUSCHAL'), ...belegeVon('E-TARIF-AUSSCHLUSS')] : belegeVon('E-FAKTOR-PAUSCHAL'),
    kontext: `Die Rechnung begründet den Faktor zu ${L.nr} konkret: ${beg}.` + (tarif ? ' Der Tarif des Patienten begrenzt laut Schreiben auf 2,3.' : ''),
    tags: ['faktor', tarif ? 'tarif' : 'pauschal'], schwer: tarif ? 'mittel' : 'leicht',
  };
};

// --- Faktor bis 2,3 gekürzt
S['E-FAKTOR-KUERZUNG-UNTER-2-3'] = (ctx) => {
  const w = V(ctx);
  const kandidaten = [
    () => pos('GOZ 0010', 2.3), () => pos('GOZ 2080', 2.3, 1, { zahn: pick(SZ) }), () => pos('GOZ 2410', 2.3, pick([2, 3]), { zahn: pick(MOLAR) }),
    () => pos('GOZ 2210', 2.3, 1, { zahn: pick(ALLZ) }), () => pos('GOZ 4000', 2.3), () => pos('GOZ 1040', 2.3, int(20, 28)), () => pos('GOZ 2100', 2.3, 1, { zahn: pick(SZ) }),
  ];
  const ps = shuffle([...kandidaten]).slice(0, int(1, 3)).map((f) => f());
  const ziel = pick([1.8, 2.0, 1.5, 2.0]);
  const kz = r2(ps.reduce((s, p) => s + differenz(p, ziel), 0));
  const nrs = ps.map((p) => p.nr).join(', ');
  const A = [
    () => `Für Leistungen durchschnittlicher Schwierigkeit halten wir einen Faktor von ${fk(ziel)} für angemessen. Die Positionen ${nrs} haben wir entsprechend bewertet.`,
    () => `Nach Auffassung ${w.berater === 'wir' ? 'der Festsetzungsstelle' : 'unseres Beratungszahnarztes'} handelte es sich bei ${nrs} um Leistungen ohne Besonderheiten. Angemessen ist hierfür der ${fk(ziel)}-fache Satz.`,
    () => `Der 2,3-fache Satz ist nur für Leistungen mittlerer Schwierigkeit vorgesehen. Da hier eine einfache Ausführung vorlag, ${ctx.kt === 'Beihilfe' ? 'ist' : 'erstatten wir'} ${nrs} ${ctx.kt === 'Beihilfe' ? `nur mit dem ${fk(ziel)}-fachen Satz beihilfefähig` : `auf Basis des ${fk(ziel)}-fachen Satzes`}.`,
    () => `Bei ${nrs} wurde jeweils der 2,3-fache Satz angesetzt. Wir legen für diese Routineleistungen den Faktor ${fk(ziel)} zugrunde.`,
  ];
  return {
    eids: ['E-FAKTOR-KUERZUNG-UNTER-2-3'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'widersprechen',
    kern: `Der 2,3-fache Satz darf ohne Begründung berechnet werden; eine Kürzung auf ${fk(ziel)} ohne substantiierte Darlegung einer unterdurchschnittlichen Leistung ist unberechtigt, daher widersprechen.`,
    kurz: `${nrs} von 2,3 auf ${fk(ziel)} (widersprechen)`,
    belege: belegeVon('E-FAKTOR-KUERZUNG-UNTER-2-3'), kontext: 'Die Positionen wurden mit dem 2,3-fachen Satz ohne Begründung berechnet; Auffälligkeiten sind nicht dokumentiert.',
    tags: ['faktor', 'unter_2_3'], schwer: 'leicht',
  };
};

// --- Faktorgrund in Leistungsbeschreibung
S['E-FAKTORGRUND-IN-LEISTUNGSBESCHREIBUNG'] = (ctx) => {
  const w = V(ctx);
  const v = wpick({ mehrschicht: 22, ausstattung: 13, mikro_doppelt: 12, mikro_ok: 20, konkret: 33 });
  const f = pick([2.8, 3.0, 3.2, 3.5]);
  let p, ps, beg, empf, kern, kontext, extra = [], schwer = 'mittel';
  if (v === 'mehrschicht') {
    beg = pick(['Mehrschichttechnik', 'Adhäsivtechnik mit Mehrschichtaufbau', 'aufwendige Adhäsivtechnik', 'Schichttechnik in mehreren Inkrementen']);
    p = pos(pick(['GOZ 2080', 'GOZ 2100', 'GOZ 2120']), f, 1, { zahn: pick(SZ), begruendung: beg }); ps = [p];
    empf = 'korrigieren'; kern = `„${beg}“ ist Teil der Leistungsbeschreibung von ${p.nr} und darf nach § 5 Abs. 2 GOZ nicht zur Steigerung dienen; Rechnung korrigieren oder einen anderen, wirklich patientenbezogenen Grund aus der Dokumentation erläutern.`;
    kontext = `Die Dokumentation zu ${p.nr} nennt keine weiteren Besonderheiten.`; extra = ['T-KORREKTUR-ALLGEMEIN', 'P-GOZ-2060-2120', 'R-GOZ-5-2'];
  } else if (v === 'ausstattung') {
    beg = pick(['Einsatz modernster Praxistechnik', 'digitale Abformung mit Intraoralscanner', 'Verwendung hochwertiger Instrumente', 'Behandlung mit neuester Gerätegeneration']);
    p = pos(pick(['GOZ 2210', 'GOZ 2160', 'GOZ 2080']), f, 1, { zahn: pick(SZ), begruendung: beg }); ps = [p];
    empf = 'korrigieren'; kern = `„${beg}“ beschreibt die Praxisausstattung und keinen patientenbezogenen Umstand; die Steigerung zu ${p.nr} ist so nicht begründet, Rechnung korrigieren.`;
    kontext = 'Weitere patientenbezogene Gründe sind nicht dokumentiert.'; extra = ['T-KORREKTUR-ALLGEMEIN', 'R-GOZ-5-2'];
  } else if (v === 'mikro_doppelt') {
    beg = 'Einsatz des OP-Mikroskops';
    const z = pick(MOLAR);
    p = pos('GOZ 2410', f, pick([3, 4]), { zahn: z, begruendung: beg });
    ps = [p, pos('GOZ 0110', 1.0, 1, { zahn: z })];
    empf = 'korrigieren'; kern = 'Neben GOZ 2410 wurde bereits der Zuschlag GOZ 0110 für das OP-Mikroskop berechnet; das Mikroskop kann nicht zusätzlich als Faktorgrund dienen, die Steigerung ist zu korrigieren.';
    kontext = 'Der Zuschlag GOZ 0110 steht auf derselben Rechnung.'; extra = ['T-KORREKTUR-ALLGEMEIN', 'P-GOZ-0110', 'B-01']; schwer = 'mittel';
  } else if (v === 'mikro_ok') {
    beg = 'Einsatz des OP-Mikroskops zur Kariesentfernung an der subgingivalen Kavitätengrenze';
    p = pos(pick(['GOZ 2080', 'GOZ 2100']), f, 1, { zahn: pick(SZ), begruendung: beg }); ps = [p];
    empf = 'widersprechen'; kern = `Für ${p.nr} ist der Zuschlag GOZ 0110 nicht vorgesehen; der Mehraufwand durch das Mikroskop ist nach Beratungsforum über den Faktor zu berücksichtigen, die Kürzung ist unberechtigt.`;
    kontext = `Ein Zuschlag GOZ 0110 wurde nicht berechnet; das Mikroskop wurde wegen der subgingivalen Kavitätengrenze eingesetzt.`; extra = ['B-01', 'P-GOZ-0110', 'T-GEGEN-FAKTOR-BEGRUENDUNG']; schwer = 'schwer';
  } else {
    const L = pick(FAKTOR_LEISTUNGEN.filter((x) => x.z));
    beg = pick(L.gr);
    p = pos(L.nr, f, L.n ? pick(L.n) : 1, { zahn: pick(L.z), begruendung: beg }); ps = [p];
    empf = 'widersprechen'; kern = `Die Begründung zu ${p.nr} beschreibt einen patientenbezogenen Befund und nicht den Leistungsinhalt; der Einwand trifft nicht zu, die Begründung ist zu erläutern und der Kürzung zu widersprechen.`;
    kontext = `Rechnung und Dokumentation: ${beg}.`; extra = ['T-GEGEN-FAKTOR-BEGRUENDUNG', 'R-GOZ-5-2', 'R-GOZ-10-3'];
  }
  const kz = differenz(p, 2.3);
  const A = [
    () => `Die zu ${p.nr} angegebene Begründung („${beg}“) beschreibt den Leistungsinhalt bzw. die Praxisausstattung. Solche Merkmale bleiben bei der Bemessung außer Betracht (§ 5 Abs. 2 GOZ). Wir haben den Faktor auf 2,3 gekürzt.`,
    () => `Bemessungskriterien, die bereits in der Leistungsbeschreibung berücksichtigt sind, rechtfertigen keinen höheren Steigerungssatz. Dies trifft auf die Angabe „${beg}“ zu ${p.nr} zu. ${cap(w.ef)} ist daher nur der 2,3-fache Satz.`,
    () => `${cap(w.berater)} weist darauf hin, dass „${beg}“ kein Umstand des Einzelfalls ist, sondern zur regulären Leistung nach ${p.nr} gehört. Der Mehrbetrag über dem Schwellenwert bleibt unberücksichtigt.`,
    () => `Der Faktor ${fk(f)} bei ${p.nr} wird mit „${beg}“ begründet. Das ist aus unserer Sicht Teil der Gebührenbeschreibung und kein besonderer Aufwand; wir legen 2,3 zugrunde.`,
  ];
  return {
    eids: ['E-FAKTORGRUND-IN-LEISTUNGSBESCHREIBUNG'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: empf, kern,
    kurz: `${p.nr} Faktorgrund „${beg}“ (${empf})`, belege: [...belegeVon('E-FAKTORGRUND-IN-LEISTUNGSBESCHREIBUNG'), ...extra], kontext,
    tags: ['faktor', 'leistungsbeschreibung', v], schwer,
  };
};

// --- Wirtschaftliche Aufklärung
S['E-WIRTSCHAFTLICHE-AUFKLAERUNG'] = (ctx) => {
  const { L, f, zahn, anz } = faktorLeistung();
  const beg = pick(L.gr);
  const p = pos(L.nr, f, anz, { zahn, begruendung: beg });
  const kz = differenz(p, 2.3);
  const info = chance(0.35);
  const A = [
    () => `Der erhöhte Faktor bei ${L.nr} war bereits vor Behandlungsbeginn absehbar. Die versicherte Person hätte vorab über die voraussichtlichen Kosten informiert werden müssen. Wir erstatten daher nur den 2,3-fachen Satz.`,
    () => `Da der Steigerungssatz von ${fk(f)} vorhersehbar war, wäre eine wirtschaftliche Aufklärung in Textform erforderlich gewesen. Eine solche liegt uns nicht vor; den Mehrbetrag zu ${L.nr} übernehmen wir nicht.`,
    () => `Uns liegt kein Nachweis vor, dass vor der Behandlung über die zu erwartenden Kosten der Position ${L.nr} aufgeklärt wurde. Den Betrag über dem Schwellenwert sehen wir deshalb als nicht erstattungsfähig an.`,
  ];
  return {
    eids: ['E-WIRTSCHAFTLICHE-AUFKLAERUNG'], positionen: [p], kuerzung: kz, absatz: pick(A)(),
    empfehlung: info ? 'widersprechen' : 'pruefen',
    kern: info ? 'Eine Kosteninformation in Textform lag vor; zudem betrifft die wirtschaftliche Aufklärung nur das Verhältnis Praxis–Patient und ist kein Kürzungsgrund für die Erstattung, daher widersprechen und die Faktorbegründung erläutern.'
      : 'Die wirtschaftliche Aufklärung betrifft nur das Verhältnis Praxis–Patient und ist kein Grund, die Erstattung zu kürzen; die Praxis prüft, ob sie eine Kosteninformation gegeben hat, und erläutert die Faktorbegründung.',
    kurz: `${L.nr} wegen fehlender Kostenaufklärung (${info ? 'widersprechen' : 'prüfen'})`,
    belege: [...belegeVon('E-WIRTSCHAFTLICHE-AUFKLAERUNG'), 'F-ZA-630C3', 'T-GEGEN-FAKTOR-BEGRUENDUNG'],
    kontext: (info ? 'Ein vom Patienten unterschriebener Kostenvoranschlag in Textform liegt in der Akte. ' : 'Ob eine schriftliche Kosteninformation gegeben wurde, ist noch zu klären. ') + `Faktorbegründung auf der Rechnung: ${beg}.`,
    tags: ['faktor', 'aufklaerung'], schwer: 'mittel',
  };
};

// --- Vereinbarung nach § 2 GOZ
S['E-VEREINBARUNG-2-GOZ'] = (ctx) => {
  const w = V(ctx);
  const L = pick(FAKTOR_LEISTUNGEN.filter((x) => x.z));
  const f = pick([4.0, 4.5, 5.0, 5.5, 6.0]);
  const p = pos(L.nr, f, L.n ? pick(L.n) : 1, { zahn: pick(L.z), begruendung: 'Vereinbarung nach § 2 Abs. 1 und 2 GOZ' });
  let grenze = 3.5, grenzTxt = 'Höchstsatz (3,5-fach)', extra = [];
  if (ctx.kt === 'Beihilfe') {
    if (ctx.land === 'Bayern') { grenze = 2.3; grenzTxt = 'Schwellenwert (2,3-fach)'; }
    extra = [`BH-${BH_KEY[ctx.land]}-VEREINBARUNG`, ...(ALLE[`BH-${BH_KEY[ctx.land]}-VEREINBARUNG`].recht_ids || []), 'T-PATIENT-WARUM-BEIHILFE', 'BH-BUND-INNENVERHAELTNIS'];
  } else extra = ['T-PATIENT-WARUM-PKV'];
  const kz = differenz(p, grenze);
  const normBH = { Bund: '§ 6 Abs. 5 BBhV', Bayern: '§ 7 Abs. 1 BayBhV', BW: '§ 5 Abs. 3 BVO BW' }[ctx.land];
  const A = ctx.kt === 'Beihilfe' ? [
    () => `Für ${L.nr} liegt eine Vereinbarung nach § 2 GOZ mit dem ${fk(f)}-fachen Satz vor. Aufwendungen aus einer solchen Vereinbarung sind nach ${normBH} nur bis zum ${grenzTxt} beihilfefähig.`,
    () => `Die über den ${grenzTxt} hinausgehenden Gebühren aus der abweichenden Vereinbarung (${L.nr}, Faktor ${fk(f)}) können nicht als beihilfefähig anerkannt werden (${normBH}).`,
  ] : [
    () => `Für ${L.nr} wurde aufgrund einer Vereinbarung nach § 2 GOZ der ${fk(f)}-fache Satz berechnet. Gebühren oberhalb des Gebührenrahmens der GOZ sind nach Ihrem Tarif nicht erstattungsfähig; wir erstatten bis zum 3,5-fachen Satz.`,
    () => `Die abweichende Honorarvereinbarung (Faktor ${fk(f)} bei ${L.nr}) haben wir zur Kenntnis genommen. Unsere Leistungspflicht ist jedoch auf den Höchstsatz der GOZ begrenzt.`,
    () => `Leistungen aus einer Vereinbarung nach § 2 Abs. 1 GOZ erstatten wir nur bis zum ${grenzTxt}. Der Mehrbetrag zu ${L.nr} verbleibt bei ${w.personDat}.`,
  ];
  return {
    eids: ['E-VEREINBARUNG-2-GOZ'], positionen: [p], kuerzung: kz, absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: `Die Begrenzung auf den ${grenzTxt} betrifft nur die Erstattung; der vereinbarte Honoraranspruch zu ${L.nr} bleibt bestehen, der Patient ist über den selbst zu tragenden Mehrbetrag zu informieren.`,
    kurz: `${L.nr} Vereinbarung Faktor ${fk(f)} (Patient informieren)`,
    belege: [...belegeVon('E-VEREINBARUNG-2-GOZ'), ...extra], kontext: 'Eine formgerechte Vereinbarung nach § 2 Abs. 2 GOZ wurde vor Behandlungsbeginn unterschrieben.',
    tags: ['vereinbarung'], schwer: 'leicht',
  };
};

// --- Vereinbarung formunwirksam
S['E-VEREINBARUNG-FORM'] = (ctx) => {
  const L = pick(FAKTOR_LEISTUNGEN.filter((x) => x.z));
  const f = pick([4.0, 4.5, 5.0]);
  const p = pos(L.nr, f, L.n ? pick(L.n) : 1, { zahn: pick(L.z), begruendung: 'Vereinbarung nach § 2 GOZ' });
  const kz = differenz(p, 3.5);
  const mangel = pick([
    'die Vereinbarung erst am Behandlungstag nach Beginn der Behandlung unterzeichnet wurde',
    'der Hinweis fehlt, dass eine Erstattung möglicherweise nicht in vollem Umfang gewährleistet ist',
    'die Vereinbarung zusätzlich Zahlungs- und Abtretungsbedingungen enthält',
    'Steigerungssatz und Betrag nicht für jede Leistung einzeln ausgewiesen sind',
  ]);
  const falsch = chance(0.5);
  const A = [
    () => `Die vorgelegte Vereinbarung zu ${L.nr} entspricht nicht den Anforderungen des § 2 Abs. 2 GOZ, da ${mangel}. Wir erstatten deshalb höchstens den 3,5-fachen Satz.`,
    () => `Bei Prüfung der Honorarvereinbarung ist aufgefallen, dass ${mangel}. Eine wirksame Vereinbarung liegt damit nicht vor; den Betrag über dem Gebührenrahmen (${L.nr}, Faktor ${fk(f)}) übernehmen wir nicht.`,
    () => `Die Vereinbarung über den ${fk(f)}-fachen Satz ist formunwirksam, weil ${mangel}. ${ctx.kt === 'Beihilfe' ? 'Beihilfefähig' : 'Erstattungsfähig'} ist daher nur der Höchstsatz.`,
  ];
  return {
    eids: ['E-VEREINBARUNG-FORM'], positionen: [p], kuerzung: kz, absatz: pick(A)(),
    empfehlung: falsch ? 'widersprechen' : 'korrigieren',
    kern: falsch ? 'Die Vereinbarung erfüllt nach der Akte alle Formerfordernisse des § 2 Abs. 2 GOZ; der behauptete Mangel liegt nicht vor, daher mit Vorlage der Vereinbarung widersprechen.'
      : `Der Formmangel (${mangel}) macht die Vereinbarung unwirksam; die Rechnung ist auf den Gebührenrahmen der GOZ zu korrigieren, der Anspruch bis zum zulässigen Satz bleibt bestehen.`,
    kurz: `Vereinbarung ${L.nr} formunwirksam (${falsch ? 'widersprechen' : 'korrigieren'})`,
    belege: [...belegeVon('E-VEREINBARUNG-FORM'), 'R-GOZ-2-2', 'F-ZA-2-2', ...(falsch ? [] : ['T-KORREKTUR-ALLGEMEIN'])],
    kontext: falsch ? 'Die Vereinbarung wurde zwei Wochen vor Behandlungsbeginn persönlich besprochen und unterschrieben; sie enthält Nummer, Bezeichnung, Faktor, Betrag und den Erstattungshinweis, sonst nichts. Der Patient erhielt einen Abdruck.'
      : `Laut Akte trifft zu, dass ${mangel}.`,
    tags: ['vereinbarung', 'formmangel'], schwer: falsch ? 'mittel' : 'leicht',
  };
};

// --- Verlangensleistung
S['E-VERLANGENSLEISTUNG'] = (ctx) => {
  const w = V(ctx);
  const v = pick(['austausch', 'krone', 'austausch']);
  const z = v === 'krone' ? pick(FZ) : pick(SZ);
  const nr = v === 'krone' ? 'GOZ 2210' : pick(['GOZ 2080', 'GOZ 2100']);
  const anz = v === 'krone' ? 1 : int(2, 4);
  const p = pos(nr, 2.3, anz, { zahn: v === 'krone' ? z : null });
  const ps = [p];
  if (v === 'krone') ps.push(sach('Labor (§ 9 GOZ)', int(280, 520) + int(0, 99) / 100));
  const kz = summe(ps);
  const falsch = chance(0.3);
  const was = v === 'krone' ? `der Ersatz der Krone an Zahn ${z} aus farblichen Gründen` : `der Austausch intakter Füllungen auf Wunsch`;
  const A = [
    () => `Bei ${was} handelt es sich um eine Leistung auf Verlangen im Sinne des § 1 Abs. 2 GOZ. Eine medizinische Notwendigkeit ist nicht erkennbar; die Aufwendungen sind ${w.nef}.`,
    () => `Die Behandlung (${nr}${anz > 1 ? `, ${anz}x` : ''}) erfolgte nach den Unterlagen aus ästhetischen Gründen. Leistungen, die über das Maß einer medizinisch notwendigen Versorgung hinausgehen, ${ctx.kt === 'Beihilfe' ? 'sind nicht beihilfefähig' : 'sind vom Versicherungsschutz nicht umfasst'}.`,
    () => `Nach den eingereichten Unterlagen war ${was} nicht medizinisch begründet. ${ctx.kt === 'Beihilfe' ? 'Verlangensleistungen sind nicht beihilfefähig.' : 'Für Leistungen auf Verlangen besteht kein Erstattungsanspruch.'}`,
  ];
  return {
    eids: ['E-VERLANGENSLEISTUNG'], positionen: ps, kuerzung: kz, absatz: pick(A)(),
    empfehlung: falsch ? 'widersprechen' : 'patient_informieren',
    kern: falsch ? 'Die Behandlung war wegen dokumentierter Sekundärkaries und Randspalten medizinisch notwendig und ist nicht als Verlangensleistung gekennzeichnet; der Einordnung ist mit Befund zu widersprechen.'
      : 'Die Leistung wurde als Verlangensleistung vereinbart und ist nicht erstattungsfähig; den Patienten informieren, dass der Honoraranspruch bleibt und er die Kosten selbst trägt.',
    kurz: `${nr} als Verlangensleistung (${falsch ? 'widersprechen' : 'Patient informieren'})`,
    belege: [...belegeVon('E-VERLANGENSLEISTUNG'), ...(ctx.kt === 'Beihilfe' ? ['T-PATIENT-WARUM-BEIHILFE', `BH-${BH_KEY[ctx.land]}-VEREINBARUNG`] : ['T-PATIENT-WARUM-PKV']), ...(falsch ? ['T-GEGEN-NOTWENDIGKEIT'] : [])].filter((id) => id !== 'BH-NRW-VEREINBARUNG'),
    kontext: falsch ? 'Befund: Sekundärkaries und Randspalten röntgenologisch dokumentiert; keine Vereinbarung als Verlangensleistung.' : 'Die Leistung wurde vorab schriftlich als Verlangensleistung vereinbart und auf der Rechnung gekennzeichnet.',
    tags: ['verlangensleistung'], schwer: falsch ? 'mittel' : 'leicht',
  };
};

// --- Analog abgelehnt
const ANALOG_PRO = [
  { nr: 'GOZ 2300a', txt: 'Entfernung einer definitiven Wurzelkanalfüllung bei Revision', b: 'B-62', z: MOLAR },
  { nr: 'GOZ 2300a', txt: 'Entfernung eines frakturierten Wurzelkanalinstruments', b: 'B-08', z: MOLAR },
  { nr: 'GOZ 2060a', txt: 'MTA-Verschluss eines weiten apikalen Foramens', b: 'B-06', z: FZ },
  { nr: 'GOZ 2060a', txt: 'Verschluss einer Perforation zum Parodontium', b: 'B-07', z: MOLAR },
  { nr: 'GOZ 2360a', txt: 'Entfernung nekrotischen Pulpagewebes', b: 'B-09', z: SZ },
  { nr: 'GOZ 2260a', txt: 'Wiedereingliederung eines andernorts gefertigten Provisoriums', b: 'B-16', z: ALLZ },
  { nr: 'GOZ 7010a', txt: 'Protrusionsschiene bei Schlafapnoe, bimaxillär verankert', b: 'B-20', z: null, anz: 2 },
  { nr: 'GOZ 4100a', txt: 'Periimplantitisbehandlung im offenen Verfahren', b: 'B-19', z: [36, 46, 26, 16] },
  { nr: 'GOZ 2270a', txt: 'provisorische Stiftverankerung einer vorhandenen Krone', b: 'B-43', z: FZ },
  { nr: 'GOZ 2270a', txt: 'Wiederherstellung eines direkten Provisoriums mit Abformung', b: 'B-51', z: SZ },
  { nr: 'GOZ 4110a', txt: 'antimikrobielle photodynamische Therapie bei nichtchirurgischer Periimplantitisbehandlung', b: 'B-46', z: [36, 46, 26] },
  { nr: 'GOZ 6010a', txt: 'KFO-Analyse digitaler Situationsmodelle', b: 'B-53', z: null },
  { nr: 'GOZ 2270a', txt: 'Umarbeitung einer Krone zum Provisorium', b: 'B-31', z: SZ },
  { nr: 'GOZ 5000a', txt: 'Erneuerung eines Primärteleskops bei Reparatur', b: 'B-44', z: [33, 43, 34, 44] },
  { nr: 'GOZ 6000a', txt: 'Fotografie zur Diagnostik der Lachlinie vor prothetischer Planung', b: 'B-15', z: null },
];
const ANALOG_CONTRA = [
  { nr: 'GOZ 2390a', txt: 'erschwertes Aufsuchen enger Kanaleingänge', b: 'B-10', z: MOLAR, kern: 'Für das erschwerte Aufsuchen enger Kanaleingänge ist nach dem Beratungsforum keine Analogberechnung möglich; der Mehraufwand ist über den Faktor abzubilden, die Rechnung ist zu korrigieren.' },
  { nr: 'GOZ 0110a', txt: 'Zuschlag OP-Mikroskop bei Kompositfüllung', b: 'B-01', z: SZ, kern: 'Der Mikroskop-Zuschlag 0110 darf nicht analog auf andere Leistungen übertragen werden; der Aufwand ist über den Faktor zu berücksichtigen, die Analogposition ist zu streichen.' },
  { nr: 'GOZ 6000a', txt: 'Fotodokumentation des Behandlungsverlaufs', b: 'B-15', z: null, kern: 'Fotos zur reinen Dokumentation sind mit den Gebühren abgegolten und nur zu diagnostischen oder therapeutischen Zwecken analog berechenbar; die Position ist zu korrigieren.' },
  { nr: 'GOZ 2290a', txt: 'mikroskopische intrakoronale Diagnostik vor Wurzelkanalbehandlung in derselben Sitzung', b: 'B-50', z: MOLAR, kern: 'Folgt in derselben Sitzung eine Wurzelbehandlung mit Zuschlag 0110, ist die IKD damit abgegolten; die Analogposition 2290a ist zu streichen.' },
  { nr: 'GOZ 0090a', txt: 'computergesteuerte Anästhesie', b: 'B-22', z: SZ, kern: 'Computergesteuerte Anästhesie ist originär nach 0090/0100 zu berechnen, nicht analog; Rechnung korrigieren.' },
];
S['E-ANALOG-ABGELEHNT'] = (ctx) => {
  const w = V(ctx);
  const pro = chance(0.8);
  const a = pro ? pick(ANALOG_PRO) : pick(ANALOG_CONTRA);
  const zahn = a.z ? pick(a.z) : null;
  const fZufall = a.nr === 'GOZ 2290a' ? 2.3 : pick([2.3, 2.3, 2.3, 2.5]);
  // Zuschläge mit „nur einfacher Satz“ (z. B. 0110) auch entsprechend nur einfach berechnen
  const f = gebEintrag(a.nr).nur_einfacher_satz ? 1.0 : fZufall;
  const p = pos(a.nr, f, a.anz || 1, { zahn, bezeichnung: `${a.txt} (entsprechend ${a.nr.replace(/a$/, '').replace('GOZ ', 'GOZ-Nr. ')})` });
  const ps = [p];
  if (a.nr === 'GOZ 2290a') ps.push(pos('GOZ 2410', 2.3, 3, { zahn }), pos('GOZ 0110', 1.0, 1, { zahn }));
  const kz = p.betrag;
  const A = [
    () => `Die analog berechnete Leistung ${a.nr} („${a.txt}“) ist nach Auffassung ${w.berater === 'wir' ? 'der Festsetzungsstelle' : 'unseres Beratungszahnarztes'} Bestandteil anderer Gebührennummern und nicht gesondert berechnungsfähig (§ 4 Abs. 2 GOZ).`,
    () => `Eine Analogberechnung nach § 6 Abs. 1 GOZ setzt eine selbständige, nicht im Gebührenverzeichnis enthaltene Leistung voraus. Diese Voraussetzung sehen wir bei ${a.nr} (${a.txt}) nicht als erfüllt an; der Betrag von ${eur(kz)} ist ${w.nef}.`,
    () => `Die Position ${a.nr} können wir nicht berücksichtigen. Die beschriebene Leistung („${a.txt}“) ist im Leistungsumfang der übrigen berechneten Gebühren enthalten.`,
    () => `Für „${a.txt}“ gibt es aus unserer Sicht keine Grundlage für eine entsprechende Berechnung. ${cap(w.ef)} sind nur die originären Gebührennummern; ${a.nr} wurde gestrichen.`,
    () => `Analogbewertungen erkennen wir nur an, wenn die Leistung nicht bereits Teil einer anderen Nummer ist. Bei ${a.nr}${zTxt(zahn)} ist das nach unserer Prüfung der Fall.`,
  ];
  return {
    eids: ['E-ANALOG-ABGELEHNT'], positionen: ps, kuerzung: kz, absatz: pick(A)(),
    empfehlung: pro ? 'widersprechen' : 'korrigieren',
    kern: pro ? `Die Analogberechnung ${a.nr} für „${a.txt}“ entspricht der im Beratungsforum konsentierten Empfehlung (${a.b.replace('B-', 'Beschluss ')}); die Ablehnung ist unberechtigt, daher nach § 6 Abs. 1 GOZ widersprechen.` : a.kern,
    kurz: `${a.nr} analog (${pro ? 'konsentiert, widersprechen' : 'Beschluss dagegen, korrigieren'})`,
    belege: [...belegeVon('E-ANALOG-ABGELEHNT'), a.b, ...(pro ? [] : ['T-KORREKTUR-ALLGEMEIN'])],
    kontext: `Die Rechnung weist ${a.nr} als „${a.txt}“ mit Hinweis auf die entsprechende Nummer aus.` + (a.nr === 'GOZ 2290a' ? ' In derselben Sitzung folgte die Wurzelkanalaufbereitung mit Zuschlag 0110.' : ''),
    tags: ['analog', pro ? 'beschluss_pro' : 'beschluss_contra'], schwer: pro ? 'mittel' : 'schwer',
  };
};

// --- Analoggebühr herabgestuft
S['E-ANALOG-GEBUEHR-HERABGESTUFT'] = (ctx) => {
  const w = V(ctx);
  const v = pick(['konsens', 'konsens', 'hoeher', 'hoeher']);
  let p, ersatz, txt, b, z;
  if (v === 'konsens') {
    const a = pick([
      { nr: 'GOZ 2300a', e: 'GOZ 2290', txt: 'Entfernung einer definitiven Wurzelkanalfüllung', b: 'B-62' },
      { nr: 'GOZ 7010a', e: 'GOZ 2290', txt: 'Protrusionsschiene', b: 'B-20' },
      { nr: 'GOZ 2060a', e: 'GOZ 2360', txt: 'MTA-Verschluss eines weiten Foramens', b: 'B-06' },
      { nr: 'GOZ 2270a', e: 'GOZ 2260', txt: 'Wiederherstellung eines direkten Provisoriums mit Abformung', b: 'B-51' },
    ]);
    z = a.nr === 'GOZ 7010a' ? null : pick(MOLAR);
    p = pos(a.nr, 2.3, 1, { zahn: z, bezeichnung: `${a.txt} (entsprechend)` }); ersatz = a.e; txt = a.txt; b = a.b;
  } else {
    const a = pick([
      { nr: 'GOZ 2410a', e: 'GOZ 2300', txt: 'Entfernung einer definitiven Wurzelkanalfüllung', b: 'B-62' },
      { nr: 'GOZ 2120a', e: 'GOZ 2060', txt: 'MTA-Verschluss einer Perforation', b: 'B-07' },
      { nr: 'GOZ 2410a', e: 'GOZ 2360', txt: 'Entfernung nekrotischen Pulpagewebes', b: 'B-09' },
      { nr: 'GOZ 2220a', e: 'GOZ 2260', txt: 'Wiedereingliederung eines andernorts gefertigten Provisoriums', b: 'B-16' },
    ]);
    z = pick(MOLAR);
    p = pos(a.nr, 2.3, 1, { zahn: z, bezeichnung: `${a.txt} (entsprechend)` }); ersatz = a.e; txt = a.txt; b = a.b;
  }
  const kz = r2(p.betrag - einzel(ersatz, 2.3));
  const A = [
    () => `Die Analogberechnung für „${txt}“ erkennen wir dem Grunde nach an. Als gleichwertig sehen wir jedoch die ${ersatz} an; der Differenzbetrag zu ${p.nr} ist ${w.nef}.`,
    () => `Für die entsprechende Leistung ${p.nr} legen wir die Bewertung nach ${ersatz} zugrunde, die nach Art, Kosten- und Zeitaufwand angemessen ist.`,
    () => `${cap(w.berater)} hält statt ${p.nr} die Nummer ${ersatz} für die zutreffende Analoggebühr. Wir haben die Erstattung entsprechend angepasst.`,
  ];
  return {
    eids: ['E-ANALOG-GEBUEHR-HERABGESTUFT'], positionen: [p], kuerzung: kz, absatz: pick(A)(),
    empfehlung: v === 'konsens' ? 'widersprechen' : 'pruefen',
    kern: v === 'konsens' ? `Die Praxis hat für „${txt}“ genau die im Beratungsforum konsentierte Analoggebühr gewählt; die Herabstufung auf ${ersatz} ist unberechtigt, daher widersprechen.`
      : `Die Praxis hat eine höher bewertete Analoggebühr als die konsentierte Empfehlung (${ersatz}) gewählt; sie muss die Gleichwertigkeit nach Art, Kosten und Zeit tragfähig begründen können, sonst auf ${ersatz} analog korrigieren.`,
    kurz: `${p.nr} auf ${ersatz} herabgestuft (${v === 'konsens' ? 'widersprechen' : 'prüfen'})`,
    belege: [...belegeVon('E-ANALOG-GEBUEHR-HERABGESTUFT'), b, 'P-ENDO-ANALOG'],
    kontext: v === 'konsens' ? `Die Praxis hat ${p.nr} gewählt, wie im Beratungsforum für PKV und Beihilfe empfohlen.` : `Die Praxis hat ${p.nr} gewählt; eine besondere Begründung der Wahl steht nicht auf der Rechnung.`,
    tags: ['analog', 'herabgestuft'], schwer: v === 'konsens' ? 'mittel' : 'schwer',
  };
};

// --- Zielleistung
S['E-ZIELLEISTUNG'] = (ctx) => {
  const w = V(ctx);
  const v = wpick({ '9090_gleich': 8, '9090_anders': 12, '3050_ohne': 7, '3050_mit': 12, '3230_mit': 12, '3230_ohne': 7, '4070_ait': 8, '0090_0100': 14, '2030_formgeber': 6, '2030_faden': 14 });
  let ps, strittig, neben, empf, kern, kontext, b = [];
  switch (v) {
    case '9090_gleich': case '9090_anders': {
      const z1 = pick([16, 26, 15, 25]);
      const z2 = v === '9090_gleich' ? z1 + pick([1, -1]) : pick([36, 46, 35, 45]);
      strittig = pos('GOZ 9090', 2.3, 1, { zahn: z2 }); neben = pos('GOZ 9100', 2.3, 1, { zahn: z1 });
      ps = [neben, strittig];
      empf = v === '9090_gleich' ? 'korrigieren' : 'widersprechen';
      kern = v === '9090_gleich' ? 'Die Knochengewinnung 9090 erfolgte in derselben Kieferhälfte wie die Augmentation 9100 und ist dort nicht daneben berechnungsfähig; Rechnung korrigieren.'
        : 'Die Knochengewinnung 9090 erfolgte in einer anderen Kieferhälfte als die Augmentation 9100; das Nebeneinander ist dann zulässig, daher widersprechen.';
      kontext = `Augmentation (9100) regio ${z1}, Knochengewinnung (9090) regio ${z2}.`; b = ['B-14', 'P-GOZ-9090-9130']; break;
    }
    case '3050_ohne': case '3050_mit': {
      const z = pick([...MOLAR, 18, 28, 38, 48]);
      neben = pos('GOZ 3000', 2.3, 1, { zahn: z }); strittig = pos('GOZ 3050', 2.3, 1, { zahn: z });
      ps = [neben, strittig];
      empf = v === '3050_ohne' ? 'korrigieren' : 'widersprechen';
      kern = v === '3050_ohne' ? 'Die Blutstillung 3050 ist neben der Extraktion nur bei deutlich übermäßiger Blutung mit Unterbrechung des Eingriffs berechnungsfähig; das ist nicht dokumentiert, Rechnung korrigieren.'
        : 'Die Dokumentation belegt eine übermäßige Blutung mit Unterbrechung des Eingriffs; unter dieser Bedingung ist 3050 neben der Extraktion berechnungsfähig, daher widersprechen.';
      kontext = v === '3050_ohne' ? 'Die Dokumentation vermerkt eine normale Blutung.' : 'Dokumentiert: starke Nachblutung unter Gerinnungshemmer, Eingriff zur Blutstillung unterbrochen.'; b = ['B-03', 'P-GOZ-3000-3050-3230']; break;
    }
    case '3230_mit': case '3230_ohne': {
      const z = pick([38, 48, 28, 18]);
      neben = pos('GOZ 3030', 2.3, 1, { zahn: z }); strittig = pos('GOZ 3230', 2.3, 1, { zahn: z });
      ps = [neben, strittig];
      empf = v === '3230_ohne' ? 'korrigieren' : 'widersprechen';
      kern = v === '3230_ohne' ? 'Die Knochenresektion 3230 ist neben der Osteotomie nur mit eigener Indikation und gesondertem Zugang berechenbar; beides ist nicht dokumentiert, Rechnung korrigieren.'
        : 'Die Knochenresektion hatte eine eigene Indikation mit separatem, auf der Rechnung dokumentiertem Zugang; damit ist 3230 neben 3030 berechenbar, daher widersprechen.';
      kontext = v === '3230_ohne' ? 'Auf der Rechnung steht kein eigener Zugang für 3230.' : 'Rechnung und Akte: Exostose am benachbarten Kieferkamm, eigener Schnitt, eigene Indikation.'; b = ['B-17', 'P-GOZ-3000-3050-3230']; break;
    }
    case '4070_ait': {
      const zs = andereZaehne(int(4, 8), MOLAR);
      neben = pos('GOZ 4138a', 2.3, zs.length, { bezeichnung: 'Subgingivale Instrumentierung – PAR (AIT)' }); strittig = pos('GOZ 4070', 2.3, zs.length);
      ps = [neben, strittig]; empf = 'korrigieren';
      kern = 'Neben der antiinfektiösen Therapie 4138a ist die geschlossene Parodontalchirurgie 4070 nicht berechnungsfähig; Rechnung korrigieren.';
      kontext = `AIT an den Zähnen ${zs.join(', ')} in derselben Sitzung.`; b = ['B-55', 'P-GOZ-4050-4075', 'P-PAR-S3-ANALOG']; break;
    }
    case '0090_0100': {
      const z = pick([36, 37, 46, 47]);
      neben = pos('GOZ 0100', 2.3, 1, { zahn: z }); strittig = pos('GOZ 0090', 2.3, 1, { zahn: z });
      ps = [neben, strittig]; empf = 'widersprechen';
      kern = 'Infiltrations- und Leitungsanästhesie sind bei medizinischer Notwendigkeit auch zahngleich nebeneinander berechenbar; die dokumentierte unzureichende Wirkung der Leitungsanästhesie trägt das, daher widersprechen.';
      kontext = 'Dokumentiert: Leitungsanästhesie unzureichend, zusätzliche Infiltration bukkal erforderlich.'; b = ['B-52', 'P-GOZ-0090-0100']; break;
    }
    default: {
      const z = pick(SZ);
      const fn = pick(['GOZ 2080', 'GOZ 2100']);
      neben = pos(fn, 2.3, 1, { zahn: z });
      const formgeber = v === '2030_formgeber';
      strittig = pos('GOZ 2030', 2.3, 1, { zahn: z, bezeichnung: formgeber ? 'Anlegen eines Formgebers' : 'Legen eines Retraktionsfadens zur Darstellung der subgingivalen Kavitätengrenze' });
      ps = [neben, strittig]; empf = formgeber ? 'korrigieren' : 'widersprechen';
      kern = formgeber ? `GOZ 2030 für einen Formgeber ist neben der Kompositfüllung ${fn} nicht berechnungsfähig; Rechnung korrigieren.`
        : `Das Legen eines Retraktionsfadens ist eine besondere Maßnahme nach 2030 und nicht Bestandteil von ${fn}; die Kürzung ist unberechtigt, daher widersprechen.`;
      kontext = formgeber ? '2030 wurde für den Formgeber angesetzt.' : 'Retraktionsfaden zur Darstellung der subgingivalen Kavitätengrenze dokumentiert.'; b = ['P-GOZ-2030', 'P-GOZ-2060-2120']; break;
    }
  }
  const kz = strittig.betrag;
  const A = [
    () => `Die Leistung nach ${strittig.nr} ist neben ${neben.nr} nicht berechnungsfähig, da sie Bestandteil der Zielleistung ist (§ 4 Abs. 2 GOZ).`,
    () => `Nach § 4 Abs. 2 GOZ kann eine Leistung, die Bestandteil einer anderen berechneten Leistung ist, nicht gesondert berechnet werden. Dies trifft auf ${strittig.nr} neben ${neben.nr} zu.`,
    () => `${strittig.nr}${zTxt(strittig.zahn)} ist methodisch notwendiger Teilschritt von ${neben.nr}. Eine gesonderte Berechnung ist daher ${w.nef}.`,
    () => `Wir haben ${strittig.nr} gestrichen. Diese Leistung ist mit der Gebühr nach ${neben.nr} abgegolten.`,
    () => `${cap(w.berater)} ${w.berater === 'wir' ? 'sehen' : 'sieht'} in ${strittig.nr} keine selbständige Leistung, sondern einen Bestandteil von ${neben.nr}. Der Betrag von ${eur(kz)} bleibt deshalb unberücksichtigt.`,
  ];
  return {
    eids: ['E-ZIELLEISTUNG'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: empf, kern,
    kurz: `${strittig.nr} neben ${neben.nr} (${empf})`,
    belege: [...belegeVon('E-ZIELLEISTUNG'), ...b, ...(empf === 'korrigieren' ? ['T-KORREKTUR-ALLGEMEIN'] : [])], kontext,
    tags: ['zielleistung', v], schwer: v.startsWith('2030') || v === '0090_0100' ? 'schwer' : 'mittel',
  };
};

// --- 2197
S['E-2197-NEBEN-FUELLUNG'] = (ctx) => {
  const w = V(ctx);
  const v = wpick({ fuellung: 30, fissur: 6, wf: 20, inlay: 24, aufbau: 13, tabletop: 7 });
  const z = v === 'fissur' ? pick(MOLAR) : pick(SZ);
  let neben, empf, kern, b = [], kontext;
  if (v === 'fuellung') { neben = pos(pick(['GOZ 2080', 'GOZ 2100', 'GOZ 2120']), 2.3, 1, { zahn: z }); empf = 'korrigieren'; kern = `Für 2197 neben der Kompositfüllung ${neben.nr} geht die jüngere Rechtsprechung und Kammerlage überwiegend von einer Doppelberechnung aus; Rechnung korrigieren, außer der Zahnarzt entscheidet sich bewusst für den Streit.`; kontext = 'Adhäsive Kompositfüllung ohne weitere adhäsiv befestigte Versorgung.'; b = ['T-KORREKTUR-ALLGEMEIN']; }
  else if (v === 'fissur') { neben = pos('GOZ 2000', 2.3, 1, { zahn: z }); empf = 'korrigieren'; kern = '2197 ist neben der Fissurenversiegelung 2000 nicht berechnungsfähig; Rechnung korrigieren.'; kontext = 'Versiegelung einer Fissur.'; b = ['B-02', 'T-KORREKTUR-ALLGEMEIN']; }
  else if (v === 'wf') { neben = pos('GOZ 2440', 2.3, pick([2, 3]), { zahn: pick(MOLAR) }); empf = 'widersprechen'; kern = 'Bei adhäsiver Wurzelfüllung ist 2197 neben 2440 berechnungsfähig; der Einwand trifft nicht zu, daher widersprechen.'; kontext = 'Wurzelfüllung mit adhäsivem Sealer, adhäsive Befestigung dokumentiert.'; b = ['B-04', 'P-GOZ-ENDO']; }
  else if (v === 'inlay') { neben = pos(pick(['GOZ 2160', 'GOZ 2170', 'GOZ 2220']), 2.3, 1, { zahn: z }); empf = 'widersprechen'; kern = `Die adhäsive Befestigung des laborgefertigten Werkstücks (${neben.nr}) ist nicht Bestandteil dieser Leistung; 2197 ist hier der vorgesehene Anwendungsfall, daher widersprechen.`; kontext = 'Keramikrestauration adhäsiv befestigt.'; b = ['P-GOZ-2197', 'T-GEGEN-ZIELLEISTUNG']; }
  else if (v === 'aufbau') { neben = pos('GOZ 2180', 2.3, 1, { zahn: z }); empf = 'widersprechen'; kern = 'Die Leistungsbeschreibung von 2197 nennt den plastischen Aufbau ausdrücklich; 2197 neben 2180 ist berechnungsfähig, daher widersprechen.'; kontext = 'Plastischer Aufbau in Adhäsivtechnik vor Überkronung.'; b = ['P-GOZ-2197', 'T-GEGEN-ZIELLEISTUNG']; }
  else { neben = pos('GOZ 7010a', 2.3, 1, { bezeichnung: 'Table Tops als laborgefertigtes Langzeitprovisorium (entsprechend)' }); empf = 'widersprechen'; kern = 'Bei adhäsiv befestigten Table Tops ist 2197 berechnungsfähig; der Kürzung ist zu widersprechen.'; kontext = 'Table Tops adhäsiv befestigt.'; b = ['B-28', 'P-GOZ-7000-7010']; }
  const anz = v === 'wf' ? neben.anzahl : 1;
  const p = pos('GOZ 2197', 2.3, anz, { zahn: neben.zahn || null });
  const A = [
    () => `Die GOZ-Nr. 2197 ist neben ${neben.nr} nicht berechnungsfähig. Die adhäsive Befestigung ist Bestandteil dieser Leistung (Doppelberechnungsverbot, § 4 Abs. 2 GOZ).`,
    () => `Die adhäsive Befestigung nach 2197${zTxt(neben.zahn)} wird bereits mit der Gebühr für ${neben.nr} vergütet. Der Betrag von ${eur(p.betrag)} ist ${w.nef}.`,
    () => `${cap(w.berater)} ${w.berater === 'wir' ? 'haben' : 'hat'} die Nummer 2197 gestrichen, da die Adhäsivtechnik bei ${neben.nr} zur Leistungsbeschreibung gehört.`,
    () => `Eine zusätzliche Berechnung der GOZ 2197 neben ${neben.nr} lehnen wir ab. Nach gefestigter Auffassung ist die Adhäsivtechnik in der Hauptleistung enthalten.`,
    () => `Für die Position 2197 besteht kein gesonderter Vergütungsanspruch, weil sie neben ${neben.nr} keine selbständige Leistung darstellt.`,
  ];
  return {
    eids: ['E-2197-NEBEN-FUELLUNG'], positionen: [neben, p], kuerzung: p.betrag, absatz: pick(A)(), empfehlung: empf, kern,
    kurz: `GOZ 2197 neben ${neben.nr} (${empf})`, belege: [...belegeVon('E-2197-NEBEN-FUELLUNG'), ...b], kontext,
    tags: ['2197', v], schwer: v === 'fuellung' || v === 'fissur' ? 'leicht' : 'schwer',
  };
};

// --- Abschnittsfremd
S['E-ABSCHNITTSFREMD'] = (ctx) => {
  const w = V(ctx);
  const z = pick([36, 46, 35, 45, 16, 26]);
  const ps = [pos('GOZ 9010', 2.3, 1, { zahn: z }), pos('GOZ 3290', 2.3, 1, { zahn: z, bezeichnung: 'Kontrolle nach chirurgischem Eingriff, gesonderte Sitzung' })];
  const A = [
    () => `Die Nr. 3290 ist dem Abschnitt D (Chirurgische Leistungen) zugeordnet und im Zusammenhang mit der Implantation nach Abschnitt K nicht berechnungsfähig.`,
    () => `Leistungen aus anderen Abschnitten der GOZ können neben implantologischen Leistungen nicht angesetzt werden. Die Position 3290 ist daher ${w.nef}.`,
    () => `Die Wundkontrolle nach Implantation (3290) gehört nach unserer Prüfung nicht zu den im Abschnitt K vorgesehenen Leistungen und wird nicht berücksichtigt.`,
  ];
  return {
    eids: ['E-ABSCHNITTSFREMD'], positionen: ps, kuerzung: ps[1].betrag, absatz: pick(A)(), empfehlung: 'widersprechen',
    kern: 'Gebühren sind abschnittsübergreifend berechenbar, wenn die Leistungsbeschreibung es nicht ausschließt; die Kontrolle nach dem chirurgischen Eingriff in gesonderter Sitzung ist neben der Implantation berechenbar, daher widersprechen.',
    kurz: 'GOZ 3290 abschnittsfremd (widersprechen)', belege: [...belegeVon('E-ABSCHNITTSFREMD'), 'T-GEGEN-ZIELLEISTUNG'],
    kontext: 'Die Kontrolle fand fünf Tage nach der Implantation in einer eigenen Sitzung statt.', tags: ['abschnitt'], schwer: 'mittel',
  };
};

// --- Häufigkeit
S['E-HAEUFIGKEIT'] = (ctx) => {
  const w = V(ctx);
  const v = wpick({ '2030_10': 10, '2030_4': 18, '0070_3': 10, '2400_3': 8, '4000_3': 8, '4005a_upt': 16, '0090_begr': 18, '0090_ohne': 8 });
  let ps, kz, empf, kern, kontext, b = [], grenzTxt, nr;
  switch (v) {
    case '2030_10': { nr = 'GOZ 2030'; const p = pos(nr, 2.3, 10); ps = [p, pos('GOZ 2080', 2.3, 8)]; kz = r2(einzel(nr, 2.3) * 2); empf = 'korrigieren'; kern = 'GOZ 2030 ist je Sitzung höchstens achtmal berechnungsfähig (vier Kieferhälften Ober- und Unterkiefer); die zwei überzähligen Ansätze sind zu korrigieren.'; kontext = 'Füllungen in allen vier Kieferhälften in einer Sitzung, 2030 zehnmal angesetzt.'; b = ['B-24', 'P-GOZ-2030', 'T-KORREKTUR-ALLGEMEIN']; grenzTxt = 'höchstens achtmal je Sitzung'; break; }
    case '2030_4': { nr = 'GOZ 2030'; const p = pos(nr, 2.3, 4); ps = [p, pos('GOZ 2100', 2.3, 4)]; kz = r2(einzel(nr, 2.3) * 3); empf = 'widersprechen'; kern = 'Wird in allen vier Kieferhälften gefüllt und sind jeweils besondere Maßnahmen nötig, ist 2030 je Kieferhälfte berechenbar; die Kürzung auf einen Ansatz ist unberechtigt, daher widersprechen.'; kontext = 'Je eine Füllung mit besonderen Maßnahmen in allen vier Kieferhälften (14, 25, 36, 47).'; b = ['B-24', 'B-23', 'P-GOZ-2030']; grenzTxt = 'nur einmal je Sitzung'; break; }
    case '0070_3': { nr = 'GOZ 0070'; ps = [pos(nr, 2.3, 3), pos('GOZ 0010', 2.3)]; kz = r2(einzel(nr, 2.3) * 2); empf = 'korrigieren'; kern = 'Die Vitalitätsprüfung 0070 ist je Sitzung nur einmal berechnungsfähig, unabhängig von der Zahl der Zähne; Rechnung korrigieren und den Mehraufwand gegebenenfalls über den Faktor abbilden.'; kontext = 'Drei Zähne in einer Sitzung geprüft.'; b = ['P-GOZ-0070', 'T-KORREKTUR-ALLGEMEIN']; grenzTxt = 'einmal je Sitzung'; break; }
    case '2400_3': { nr = 'GOZ 2400'; const z = pick(FZ); ps = [pos(nr, 2.3, 3, { zahn: z }), pos('GOZ 2410', 2.3, 1, { zahn: z })]; kz = einzel(nr, 2.3); empf = 'korrigieren'; kern = 'Die elektrometrische Längenbestimmung 2400 ist höchstens zweimal je Kanal und Sitzung berechnungsfähig; der dritte Ansatz ist zu streichen.'; kontext = `Einkanaliger Zahn ${z}, drei Messungen in einer Sitzung.`; b = ['P-GOZ-ENDO', 'T-KORREKTUR-ALLGEMEIN']; grenzTxt = 'höchstens zweimal je Kanal und Sitzung'; break; }
    case '4000_3': { nr = 'GOZ 4000'; ps = [pos(nr, 2.3, 1), pos('GOZ 4005', 2.3, 1)]; kz = ps[0].betrag; empf = 'korrigieren'; kern = 'Der Parodontalstatus 4000 ist höchstens zweimal jährlich berechnungsfähig; der dritte Ansatz im Jahr ist zu korrigieren.'; kontext = 'Laut Karteikarte dritter Parodontalstatus innerhalb von zwölf Monaten.'; b = ['P-GOZ-4000-4005', 'T-KORREKTUR-ALLGEMEIN']; grenzTxt = 'höchstens zweimal innerhalb eines Jahres'; break; }
    case '4005a_upt': { nr = 'GOZ 4005a'; ps = [pos(nr, 2.3, 1, { bezeichnung: 'Gingival-/Parodontalindex in der UPT (entsprechend)' }), pos('GOZ 0090a', 2.3, int(6, 14), { bezeichnung: 'Subgingivale Instrumentierung – UPT' })]; kz = ps[0].betrag; empf = 'widersprechen'; kern = 'In der UPT ist 4005 analog über die zwei regulären Ansätze hinaus konsentiert berechenbar; die Kürzung wegen Häufigkeit ist unberechtigt, daher widersprechen.'; kontext = 'Dritter Index im Jahr im Rahmen der UPT, als 4005a mit Pflichttext berechnet.'; b = ['B-54', 'P-GOZ-4000-4005']; grenzTxt = 'höchstens zweimal jährlich'; break; }
    default: { nr = 'GOZ 0090'; const z = pick(SZ); const mit = v === '0090_begr'; ps = [pos(nr, 2.3, 3, { zahn: z, begruendung: mit ? 'verzögerter Wirkungseintritt bei akuter Pulpitis, zwei Nachinjektionen' : undefined }), pos('GOZ 2410', 2.3, 2, { zahn: z })]; kz = r2(einzel(nr, 2.3) * 2); empf = mit ? 'widersprechen' : 'korrigieren'; kern = mit ? 'Die mehrfache Infiltrationsanästhesie am selben Zahn ist zulässig, wenn sie in der Rechnung begründet ist; die Begründung liegt vor, daher widersprechen.' : 'Die mehrfache Berechnung von 0090 je Zahn ist amtlich in der Rechnung zu begründen; die Begründung fehlt, Rechnung mit Begründung neu ausstellen bzw. korrigieren.'; kontext = mit ? 'Begründung auf der Rechnung vorhanden.' : 'Die Rechnung enthält keine Begründung für die Mehrfachanästhesie.'; b = ['P-GOZ-0090-0100', ...(mit ? [] : ['T-KORREKTUR-ALLGEMEIN'])]; grenzTxt = 'einmal je Zahn'; break; }
  }
  kz = r2(kz);
  const A = [
    () => `Die Leistung nach ${nr} ist ${grenzTxt} berechnungsfähig. Die darüber hinausgehenden Ansätze haben wir nicht berücksichtigt.`,
    () => `Nach den Abrechnungsbestimmungen kann ${nr} ${grenzTxt} angesetzt werden. Den Mehrbetrag von ${eur(kz)} erkennen wir nicht als ${w.ef} an.`,
    () => `Bei ${nr} wurde die zulässige Häufigkeit überschritten (${grenzTxt}). Wir haben die Anzahl entsprechend reduziert.`,
    () => `${cap(w.berater)} ${w.berater === 'wir' ? 'weisen' : 'weist'} darauf hin, dass ${nr} ${grenzTxt} berechnet werden darf. Die Kürzung beträgt ${eur(kz)}.`,
  ];
  return {
    eids: ['E-HAEUFIGKEIT'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: empf, kern,
    kurz: `${nr} Häufigkeit (${empf})`, belege: [...belegeVon('E-HAEUFIGKEIT'), ...b], kontext, tags: ['haeufigkeit', v], schwer: empf === 'widersprechen' ? 'schwer' : 'leicht',
  };
};

// --- PAR-Pflichtangabe
S['E-PAR-PFLICHTANGABE'] = (ctx) => {
  const a = pick([
    { nr: 'GOZ 4138', txt: 'Subgingivale Instrumentierung – PAR (AIT)', b: 'B-55', anz: int(6, 14) },
    { nr: 'GOZ 3010', txt: 'Subgingivale Instrumentierung – PAR (AIT)', b: 'B-55', anz: int(6, 14) },
    { nr: 'GOZ 2197', txt: 'Subgingivale Instrumentierung – UPT', b: 'B-56', anz: int(6, 12) },
    { nr: 'GOZ 8000', txt: 'PAR-Diagnostik, Staging/Grading', b: 'B-57', anz: 1 },
    { nr: 'GOZ 2110', txt: 'Parodontologisches Aufklärungs- und Therapiegespräch (ATG)', b: 'B-58', anz: 1 },
  ]);
  const korrekt = chance(0.4);
  const nr = korrekt ? a.nr + 'a' : a.nr;
  const p = pos(nr, 2.3, a.anz, korrekt ? { bezeichnung: a.txt } : {});
  const A = [
    () => `Die Nr. ${a.nr.replace('GOZ ', '')} ist bei dieser Behandlung nicht berechnungsfähig. Die abgerechnete Leistung entspricht nicht der Leistungsbeschreibung dieser Gebührennummer.`,
    () => `Für die Parodontitistherapie wurde ${nr} ${a.anz > 1 ? `${a.anz}-mal ` : ''}berechnet. Diese Gebührennummer beschreibt eine andere Leistung; der Betrag von ${eur(p.betrag)} ist nicht ${ctx.kt === 'Beihilfe' ? 'beihilfefähig' : 'erstattungsfähig'}.`,
    () => `Die Position ${nr} können wir in dieser Form nicht anerkennen. Eine Leistung dieser Art ist nach der GOZ so nicht berechnungsfähig.`,
  ];
  return {
    eids: ['E-PAR-PFLICHTANGABE'], positionen: [p], kuerzung: p.betrag, absatz: pick(A)(),
    empfehlung: korrekt ? 'widersprechen' : 'korrigieren',
    kern: korrekt ? `Die Rechnung weist ${nr} bereits mit dem Pflichttext „${a.txt}“ aus; die Analogie ist von BZÄK, PKV und Beihilfe konsentiert, daher widersprechen.`
      : `Die konsentierte PAR-Analogie verlangt die Nummer mit „a“ und den Pflichttext „${a.txt}“; die Rechnung ist als ${a.nr}a mit diesem Text neu auszustellen.`,
    kurz: `${nr} PAR-Analog (${korrekt ? 'widersprechen' : 'korrigieren'})`,
    belege: [...belegeVon('E-PAR-PFLICHTANGABE'), a.b, 'P-PAR-S3-ANALOG'],
    kontext: korrekt ? `Die Rechnung enthält ${nr} mit dem Text „${a.txt}“.` : `Auf der Rechnung steht nur „${a.nr}“ ohne „a“ und ohne Pflichttext; erbracht wurde: ${a.txt}.`,
    tags: ['par', 'pflichttext'], schwer: korrekt ? 'mittel' : 'leicht',
  };
};

// --- GOÄ-Positionen
S['E-GOAE-POSITION'] = (ctx) => {
  const w = V(ctx);
  const v = wpick({ '491': 2, roe_23: 2, dvt: 3, opg: 3, '5000_proj': 3 });
  let ps, kz, empf, kern, kontext, b = [], A;
  if (v === '491') {
    const p = pos('GOÄ 491', 2.3, 1); ps = [p, pos('GOZ 3030', 2.3, 1, { zahn: pick([38, 48]) })]; kz = p.betrag; empf = 'korrigieren';
    kern = 'GOÄ 491 ist für Zahnärzte ohne ärztliche Approbation nicht berechnungsfähig; die Anästhesie ist nach GOZ 0090/0100 zu berechnen, Rechnung korrigieren.'; kontext = 'Behandler ist Zahnarzt ohne ärztliche Approbation.'; b = ['B-12', 'P-GOAE-490-494', 'T-KORREKTUR-ALLGEMEIN'];
    A = [() => `Die GOÄ-Nr. 491 ist für Zahnärzte nicht berechnungsfähig. Wir haben den Betrag von ${eur(kz)} gestrichen.`, () => `Anästhesieleistungen nach Abschnitt D der GOÄ kann eine Zahnarztpraxis ohne ärztliche Approbation nicht berechnen; ${'GOÄ 491'} bleibt unberücksichtigt.`];
  } else if (v === 'roe_23') {
    const p = pos('GOÄ 5000', 2.3, int(2, 4)); ps = [p]; kz = differenz(p, 1.8); empf = 'korrigieren';
    kern = 'Für Röntgenleistungen liegt der Schwellenwert bei 1,8; ohne Begründung ist der 2,3-fache Satz nicht zulässig, Rechnung auf 1,8 korrigieren oder begründen.'; kontext = 'Keine Begründung für den Faktor bei GOÄ 5000.'; b = ['P-GOAE-5000-5298', 'R-GOAE-5-3', 'T-KORREKTUR-ALLGEMEIN'];
    A = [() => `Für die Röntgenleistung GOÄ 5000 wurde der 2,3-fache Satz berechnet. Für technische Leistungen erstatten wir ohne Begründung höchstens den 1,8-fachen Satz.`, () => `Bei GOÄ 5000 ist der Schwellenwert von 1,8 ohne Begründung überschritten; wir haben entsprechend gekürzt.`];
  } else if (v === 'dvt') {
    const p = pos('GOÄ 5370', 1.8, 1); ps = [p, pos('GOZ 9000', 2.3, 1)]; kz = p.betrag; empf = 'widersprechen';
    kern = 'Zahnärzte dürfen nach § 6 Abs. 2 GOZ Leistungen der GOÄ berechnen, die nicht in der GOZ stehen; die DVT mit dokumentierter Indikation ist berechnungsfähig, daher widersprechen.'; kontext = 'DVT zur Implantatplanung bei Nähe zum Nervkanal, Fachkunde vorhanden.'; b = ['P-GOAE-5370-5377', 'R-GOZ-6-2'];
    A = [() => `Die GOÄ-Nr. 5370 ist für zahnärztliche Leistungen nicht vorgesehen und daher ${w.nef}.`, () => `Eine Berechnung der digitalen Volumentomographie nach GOÄ 5370 durch die Zahnarztpraxis ist nach unserer Auffassung nicht möglich.`];
  } else if (v === 'opg') {
    const p = pos('GOÄ 5004', 1.8, 1); ps = [pos('GOZ 0010', 2.3, 1), p]; kz = p.betrag; empf = 'widersprechen';
    kern = 'Die Panoramaschichtaufnahme ist eine eigenständige GOÄ-Leistung, die nach § 6 Abs. 2 GOZ neben der Untersuchung 0010 berechenbar ist; daher widersprechen.'; kontext = 'OPG wegen Verdacht auf verlagerte Weisheitszähne.'; b = ['R-GOZ-6-2', 'T-GEGEN-ZIELLEISTUNG'];
    A = [() => `Die Panoramaschichtaufnahme (GOÄ 5004) ist mit der eingehenden Untersuchung nach GOZ 0010 abgegolten.`, () => `Neben GOZ 0010 erkennen wir die GOÄ 5004 nicht gesondert an.`];
  } else {
    const n = int(3, 4); const p = pos('GOÄ 5000', 1.8, n); ps = [p]; kz = r2(einzel('GOÄ 5000', 1.8) * (n - 1)); empf = 'widersprechen';
    kern = 'GOÄ 5000 ist je Projektion berechnungsfähig; bei mehreren dokumentierten Einzelaufnahmen ist die Kürzung auf einen Ansatz unberechtigt, daher widersprechen.'; kontext = `${n} Einzelaufnahmen in verschiedenen Regionen dokumentiert.`; b = ['B-26', 'P-GOAE-5000-5298'];
    A = [() => `GOÄ 5000 wurde ${n}-mal berechnet. Wir erkennen je Sitzung nur einen Ansatz an.`, () => `Die mehrfache Berechnung der GOÄ 5000 in einer Sitzung ist ${w.nef}; wir haben auf einen Ansatz gekürzt.`];
  }
  return {
    eids: ['E-GOAE-POSITION'], positionen: ps, kuerzung: r2(kz), absatz: pick(A)(), empfehlung: empf, kern,
    kurz: `GOÄ-Position ${v} (${empf})`, belege: [...belegeVon('E-GOAE-POSITION'), ...b], kontext, tags: ['goae', v], schwer: 'mittel',
  };
};

// --- Hygienepauschale
S['E-HYGIENEPAUSCHALE'] = (ctx) => {
  const goae = chance(0.3);
  const p = goae ? pos('GOÄ 383a', 2.3, 1, { bezeichnung: 'Hygienepauschale (entsprechend)' }) : pos('GOZ 3010a', 2.3, 1, { bezeichnung: 'Hygienepauschale (entsprechend)' });
  const ps = [pos('GOZ 0010', 2.3), p];
  const A = [
    () => `Eine Hygienepauschale (${p.nr}) ist nicht berechnungsfähig. Die Kosten der Praxishygiene sind mit den Gebühren abgegolten (§ 4 Abs. 3 GOZ).`,
    () => `Die zeitlich befristeten Regelungen zur Hygienepauschale sind ausgelaufen. ${p.nr} ist daher ${ctx.kt === 'Beihilfe' ? 'nicht beihilfefähig' : 'nicht erstattungsfähig'}.`,
    () => `Für Behandlungen im Jahr ${ctx.jahr} besteht keine Grundlage mehr für eine gesonderte Hygienepauschale. Den Betrag von ${eur(p.betrag)} haben wir gestrichen.`,
  ];
  return {
    eids: ['E-HYGIENEPAUSCHALE'], positionen: ps, kuerzung: p.betrag, absatz: pick(A)(), empfehlung: 'korrigieren',
    kern: 'Für Behandlungen nach dem 31.03.2022 gibt es keine Grundlage mehr für eine Hygienepauschale; der Einwand ist berechtigt, die Rechnung ist zu korrigieren.',
    kurz: 'Hygienepauschale (korrigieren)', belege: [...belegeVon('E-HYGIENEPAUSCHALE'), 'R-GOZ-4-3'], kontext: `Behandlung im Jahr ${ctx.jahr}.`, tags: ['hygiene'], schwer: 'leicht',
  };
};

// --- Rechnung formal
S['E-RECHNUNG-FORMAL'] = (ctx) => {
  const v = pick(['zahn', 'begruendung', 'analog', 'datum', 'material']);
  const falsch = chance(0.3);
  let ps, fehlt, strittigIdx = 0;
  if (v === 'zahn') { ps = [pos('GOZ 2100', 2.3, 2), pos('GOZ 2030', 2.3, 2)]; fehlt = 'die Bezeichnung der behandelten Zähne'; }
  else if (v === 'begruendung') { ps = [pos('GOZ 2210', 3.0, 1, { zahn: pick(SZ) })]; fehlt = 'eine Begründung für die Überschreitung des 2,3-fachen Satzes'; }
  else if (v === 'analog') { ps = [pos('GOZ 2300a', 2.3, 1, { zahn: pick(MOLAR) })]; fehlt = 'die Beschreibung der analog berechneten Leistung mit dem Hinweis „entsprechend“ und der Bezugsnummer'; }
  else if (v === 'datum') { ps = [pos('GOZ 2410', 2.3, 3, { zahn: pick(MOLAR) }), pos('GOZ 2440', 2.3, 3)]; fehlt = 'die Behandlungsdaten der einzelnen Leistungen'; }
  else { ps = [pos('GOZ 2210', 2.3, 1, { zahn: pick(SZ) }), sach('Material (§ 4 Abs. 3 GOZ)', int(18, 64) + int(0, 99) / 100)]; fehlt = 'die Einzelaufstellung der berechneten Materialien'; strittigIdx = 1; }
  const kz = v === 'zahn' || v === 'datum' ? summe(ps) : ps[strittigIdx].betrag;
  const A = [
    () => `Die Rechnung entspricht nicht den Anforderungen des § 10 GOZ, da ${fehlt} fehlt. Bitte lassen Sie uns eine berichtigte Rechnung zukommen; bis dahin können wir ${eur(kz)} nicht berücksichtigen.`,
    () => `Uns fehlt ${fehlt}. Ohne diese Angabe ist die Rechnung nicht prüffähig; der Betrag von ${eur(kz)} bleibt vorerst offen.`,
    () => `Bei Durchsicht der Rechnung haben wir festgestellt, dass ${fehlt} nicht angegeben ist (§ 10 Abs. 2 und 3 GOZ). Wir bitten um eine korrigierte Fassung.`,
  ];
  return {
    eids: ['E-RECHNUNG-FORMAL'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: falsch ? 'widersprechen' : 'korrigieren',
    kern: falsch ? `Die Rechnung enthält ${fehlt} bereits (Seite 2); der Kostenträger ist darauf hinzuweisen und um Erstattung zu bitten.` : `Es fehlt eine Pflichtangabe nach § 10 GOZ (${fehlt}); die Rechnung ist zu berichtigen und neu einzureichen.`,
    kurz: `Rechnung formal: ${fehlt} (${falsch ? 'widersprechen' : 'korrigieren'})`, belege: [...belegeVon('E-RECHNUNG-FORMAL'), 'R-GOZ-10-2', ...(falsch ? [] : ['T-KORREKTUR-ALLGEMEIN'])],
    kontext: falsch ? `Die Angabe (${fehlt}) steht auf Seite 2 der Rechnung, die dem Kostenträger offenbar nicht vorlag.` : `Auf der Rechnung fehlt tatsächlich ${fehlt}.`,
    tags: ['formal', v], schwer: 'leicht',
  };
};

// --- Labor überhöht
S['E-LABOR-UEBERHOEHT'] = (ctx) => {
  const w = V(ctx);
  const z = pick(ALLZ);
  const lab = int(320, 980) + int(0, 99) / 100;
  const ps = [pos('GOZ 2210', 2.3, 1, { zahn: z }), sach('Labor (§ 9 GOZ)', lab, { bezeichnung: 'Vollkeramikkrone, Fremdlabor' })];
  const doppelt = chance(0.2);
  const kz = doppelt ? r2(int(28, 46) + int(0, 99) / 100) : r2(lab * pick([0.15, 0.2, 0.25, 0.3]));
  const A = doppelt ? [
    () => `Die Laborrechnung zu Zahn ${z} enthält das Arbeitsmodell zweimal. Den doppelt berechneten Betrag von ${eur(kz)} erstatten wir nicht.`,
    () => `Bei Prüfung der zahntechnischen Rechnung ist eine doppelte Position (Modellherstellung) aufgefallen; der Betrag von ${eur(kz)} ist ${w.nef}.`,
  ] : [
    () => `Die berechneten Laborkosten übersteigen die ortsüblichen Preise. Wir erstatten den angemessenen Betrag; die Differenz von ${eur(kz)} ist ${w.nef}.`,
    () => `Nach unseren Vergleichswerten sind die zahntechnischen Leistungen zu Zahn ${z} überhöht. ${cap(w.ef)} ist ein um ${eur(kz)} geringerer Betrag.`,
    () => `Die Laborkosten von ${eur(lab)} halten wir für unangemessen hoch. Wir haben sie auf ein übliches Preisniveau zurückgeführt.`,
    () => `${cap(w.berater)} hat die Laborrechnung mit regionalen Durchschnittspreisen verglichen. Den darüber liegenden Anteil können wir nicht übernehmen.`,
  ];
  return {
    eids: ['E-LABOR-UEBERHOEHT'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: doppelt ? 'korrigieren' : 'widersprechen',
    kern: doppelt ? 'Die Laborrechnung enthält eine Position doppelt; der Einwand ist berechtigt, die Laborrechnung und die Praxisrechnung sind zu korrigieren.'
      : 'Nach § 9 GOZ sind die tatsächlich entstandenen angemessenen Laborkosten zu ersetzen; ein pauschaler Verweis auf ortsübliche Preise ohne wirksame Sachkostenliste trägt die Kürzung nicht, daher widersprechen.',
    kurz: `Labor ${doppelt ? 'Position doppelt (korrigieren)' : 'überhöht (widersprechen)'}`,
    belege: [...belegeVon('E-LABOR-UEBERHOEHT'), ...(doppelt ? ['T-KORREKTUR-ALLGEMEIN'] : [])],
    kontext: doppelt ? 'Die Laborrechnung führt die Modellherstellung tatsächlich zweimal auf.' : 'Die Laborrechnung des Fremdlabors liegt vollständig bei; Positionen und Material sind belegt.',
    tags: ['labor'], schwer: 'mittel',
  };
};

// --- Sachkostenliste
S['E-LABOR-SACHKOSTENLISTE'] = (ctx) => {
  const z = pick(ALLZ);
  const lab = int(380, 1200) + int(0, 99) / 100;
  const ps = [pos(pick(['GOZ 2210', 'GOZ 2220']), 2.3, 1, { zahn: z }), sach('Labor (§ 9 GOZ)', lab)];
  const kz = r2(lab * pick([0.18, 0.22, 0.27, 0.31, 0.35]));
  const liste = pick(['Sachkostenliste', 'Preis- und Leistungsverzeichnis für zahntechnische Leistungen', 'Sachkostenverzeichnis', 'Höchstpreisliste für Material- und Laborkosten']);
  const A = [
    () => `Gemäß Ihrem Tarif erstatten wir zahntechnische Leistungen bis zu den Höchstbeträgen unserer ${liste}. Der übersteigende Betrag von ${eur(kz)} ist nicht erstattungsfähig.`,
    () => `Die Laborkosten haben wir nach der ${liste} Ihres Tarifs abgerechnet. Daraus ergibt sich eine Differenz von ${eur(kz)}.`,
    () => `Ihr Versicherungsschutz umfasst Material- und Laborkosten im Rahmen der vereinbarten ${liste}. Beträge darüber hinaus können wir leider nicht übernehmen.`,
  ];
  return {
    eids: ['E-LABOR-SACHKOSTENLISTE'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: 'Die Erstattung ist durch eine im Tarif vereinbarte Sachkostenliste begrenzt; das ist eine Tariffrage, die Laborrechnung bleibt in voller Höhe geschuldet, den Patienten informieren.',
    kurz: 'Labor nach Sachkostenliste (Patient informieren)', belege: [...belegeVon('E-LABOR-SACHKOSTENLISTE'), 'T-PATIENT-WARUM-PKV'],
    kontext: 'Die Laborrechnung ist korrekt; der Tarif des Patienten enthält laut Schreiben eine Sachkostenliste.', tags: ['labor', 'tarif'], schwer: 'leicht',
  };
};

// --- Material in Praxiskosten
S['E-MATERIAL-PRAXISKOSTEN'] = (ctx) => {
  const w = V(ctx);
  const v = wpick({ komposit: 2, handschuhe: 1, naht: 1, anaesthetikum: 3, abform: 2, mta: 2 });
  const betr = int(6, 48) + int(0, 99) / 100;
  let ps, label, empf, kern, b = [];
  const z = pick(SZ);
  if (v === 'komposit') { ps = [pos('GOZ 2100', 2.3, 1, { zahn: z })]; label = 'Kompositmaterial'; empf = 'korrigieren'; kern = 'Füllungsmaterial am Stuhl ist neben 2060–2120 mit der Gebühr abgegolten (§ 4 Abs. 3 GOZ); Rechnung korrigieren.'; b = ['P-GOZ-2060-2120', 'T-KORREKTUR-ALLGEMEIN']; }
  else if (v === 'handschuhe') { ps = [pos('GOZ 3000', 2.3, 1, { zahn: z })]; label = 'Einmalhandschuhe und Desinfektion'; empf = 'korrigieren'; kern = 'Sprechstundenbedarf wie Handschuhe und Desinfektion ist mit den Gebühren abgegolten; Rechnung korrigieren.'; b = ['T-KORREKTUR-ALLGEMEIN']; }
  else if (v === 'naht') { ps = [pos('GOZ 3030', 2.3, 1, { zahn: pick([38, 48]) })]; label = 'Nahtmaterial'; empf = 'korrigieren'; kern = 'Nahtmaterial zählt zum Sprechstundenbedarf und ist nicht gesondert berechenbar; Rechnung korrigieren.'; b = ['T-KORREKTUR-ALLGEMEIN']; }
  else if (v === 'anaesthetikum') { ps = [pos('GOZ 0090', 2.3, 2, { zahn: z })]; label = 'Anästhetikum (2 Zylinderampullen)'; empf = 'widersprechen'; kern = 'Die Kosten der Anästhetika sind nach der amtlichen Bestimmung zu 0090/0100 gesondert berechenbar; daher widersprechen.'; b = ['P-GOZ-0090-0100', 'T-GEGEN-MATERIAL']; }
  else if (v === 'abform') { ps = [pos('GOZ 0050', 2.3, 2)]; label = 'Abform- und Modellmaterial'; empf = 'widersprechen'; kern = 'Abform- und Modellmaterial für Situationsmodelle ist zusätzlich berechenbar; daher widersprechen.'; b = ['P-GOZ-0050-0065', 'T-GEGEN-MATERIAL']; }
  else { const mz = pick(FZ); ps = [pos('GOZ 2440', 2.3, 1, { zahn: mz })]; label = 'MTA-Präparat für Wurzelfüllung'; empf = 'widersprechen'; kern = 'Bestimmte MTA-Präparate sind bei 2440 nach Beratungsforum zusätzlich berechenbar; daher widersprechen.'; b = ['B-11', 'P-GOZ-ENDO', 'T-GEGEN-MATERIAL']; }
  const m = sach('Material (§ 4 Abs. 3 GOZ)', betr, { bezeichnung: label });
  ps.push(m);
  const A = [
    () => `Die berechneten Materialien (${label}) sind gemäß § 4 Abs. 3 GOZ mit den Gebühren abgegolten. Den Betrag von ${eur(m.betrag)} erstatten wir nicht.`,
    () => `Kosten für ${label} gehören zu den allgemeinen Praxiskosten und sind ${w.nef}.`,
    () => `Neben ${ps[0].nr} kann ${label} nicht gesondert berechnet werden. Diese Kosten sind in der Gebühr enthalten.`,
    () => `${cap(w.berater)} ${w.berater === 'wir' ? 'haben' : 'hat'} die Materialposition „${label}“ gestrichen, da sie zu den mit der Gebühr abgegoltenen Kosten zählt.`,
  ];
  return {
    eids: ['E-MATERIAL-PRAXISKOSTEN'], positionen: ps, kuerzung: m.betrag, absatz: pick(A)(), empfehlung: empf, kern,
    kurz: `Material „${label}“ (${empf})`, belege: [...belegeVon('E-MATERIAL-PRAXISKOSTEN'), ...b], kontext: `Berechnet wurde: ${label}.`, tags: ['material', v], schwer: empf === 'korrigieren' ? 'leicht' : 'mittel',
  };
};

// --- Medizinische Notwendigkeit
S['E-MED-NOTWENDIGKEIT'] = (ctx) => {
  const w = V(ctx);
  const v = wpick({ belegt: 55, duenn: 30, nico: 15 });
  const art = pick(['krone', 'endo', 'pzr', 'schiene', 'inlay']);
  let ps, beschr, befund;
  const z = pick(SZ);
  if (v === 'nico') { ps = [pos('GOZ 3030', 2.3, 1, { zahn: pick([38, 48]), bezeichnung: 'Kieferknochen-Ausräumung bei NICO-Verdacht' }), pos('GOZ 9090', 2.3, 1)]; beschr = 'die operative Behandlung einer vermuteten Kieferostitis (NICO)'; }
  else if (art === 'krone') { ps = [pos('GOZ 2210', 2.3, 1, { zahn: z }), sach('Labor (§ 9 GOZ)', int(260, 560) + int(0, 99) / 100)]; beschr = `die Überkronung von Zahn ${z}`; befund = 'großer Substanzverlust nach Höckerfraktur, Röntgenbild und Foto in der Akte'; }
  else if (art === 'endo') { ps = [pos('GOZ 2410', 2.3, 3, { zahn: pick(MOLAR) }), pos('GOZ 2440', 2.3, 3)]; beschr = 'die Wurzelkanalbehandlung'; befund = 'irreversible Pulpitis mit Perkussionsempfindlichkeit, Röntgenbefund dokumentiert'; }
  else if (art === 'pzr') { ps = [pos('GOZ 1040', 2.3, int(22, 28))]; beschr = 'die vierte professionelle Zahnreinigung im Kalenderjahr'; befund = 'Parodontitis Stadium III in der unterstützenden Therapie, Recall-Intervall drei Monate'; }
  else if (art === 'schiene') { ps = [pos('GOZ 7010', 2.3, 1), sach('Labor (§ 9 GOZ)', int(180, 340) + int(0, 99) / 100)]; beschr = 'die Aufbissschiene'; befund = 'Bruxismus mit Abrasionen und Kiefergelenkschmerz, Funktionsbefund in der Akte'; }
  else { ps = [pos('GOZ 2160', 2.3, 1, { zahn: z }), sach('Labor (§ 9 GOZ)', int(240, 480) + int(0, 99) / 100)]; beschr = `die Einlagefüllung an Zahn ${z}`; befund = 'Sekundärkaries unter alter Füllung, Röntgenbefund vorhanden'; }
  const kz = summe(ps);
  const A = [
    () => `Nach Prüfung durch ${w.berater === 'wir' ? 'den zahnärztlichen Dienst' : w.berater} ist ${beschr} in diesem Umfang medizinisch nicht notwendig. ${ctx.kt === 'Beihilfe' ? 'Die Aufwendungen sind daher nicht beihilfefähig.' : 'Eine Leistungspflicht besteht nur für medizinisch notwendige Heilbehandlungen.'}`,
    () => `Aus den eingereichten Unterlagen ergibt sich keine Indikation für ${beschr}. Wir können die Kosten von ${eur(kz)} daher nicht übernehmen.`,
    () => `${cap(beschr)} war nach Auffassung ${w.berater === 'wir' ? 'der Festsetzungsstelle' : 'unseres beratenden Zahnarztes'} nicht erforderlich; eine einfachere Maßnahme hätte genügt.`,
    () => `Die medizinische Notwendigkeit für ${beschr} ist nicht nachgewiesen. Den Rechnungsbetrag von ${eur(kz)} erkennen wir nicht als ${w.ef} an.`,
  ];
  let empf, kern, kontext, belege = belegeVon('E-MED-NOTWENDIGKEIT'), eids = ['E-MED-NOTWENDIGKEIT'];
  if (v === 'belegt') { empf = 'widersprechen'; kontext = `Befund: ${befund}.`; kern = `Die Maßnahme war nach dem dokumentierten Befund (${befund}) objektiv vertretbar und damit medizinisch notwendig; mit Befundangabe widersprechen.`; }
  else if (v === 'duenn') { empf = 'pruefen'; kontext = 'Die Akte enthält zur Indikation nur einen knappen Vermerk; Röntgenbilder sind nicht zugeordnet.'; kern = 'Ohne aussagekräftige Dokumentation keine Stellungnahme ins Blaue; zuerst die Akte prüfen und nur mit belegtem Befund widersprechen.'; }
  else { empf = 'patient_informieren'; eids = ['E-MED-NOTWENDIGKEIT', 'E-METHODE-NICHT-ANERKANNT']; belege = [...belege, ...belegeVon('E-METHODE-NICHT-ANERKANNT'), 'B-32']; kontext = 'Behandlung wegen vermuteter NICO; kein weiterer Befund.'; kern = 'Diagnostik und Behandlung von NICO sind nach Beratungsforum nicht medizinisch notwendig; keine Stellungnahme, den Patienten informieren.'; }
  return {
    eids, positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: empf, kern, kurz: `med. Notwendigkeit ${beschr} (${empf})`,
    belege, kontext, tags: ['notwendigkeit', v === 'nico' ? 'nico' : art], schwer: v === 'belegt' ? 'mittel' : 'schwer', ganz: true,
  };
};

// --- Implantat statt Brücke
S['E-IMPLANTAT-STATT-BRUECKE'] = (ctx) => {
  const z = pick([36, 46, 35, 45, 26, 16]);
  const ps = [pos('GOZ 9000', 2.3, 1), pos('GOZ 9010', 2.3, 1, { zahn: z }), sach('Material (§ 4 Abs. 3 GOZ)', int(280, 460), { bezeichnung: 'Implantat' })];
  const vergleich = r2(summe(ps) * pick([0.45, 0.5, 0.55, 0.6, 0.65]));
  const kz = r2(summe(ps) - vergleich);
  const tarif = chance(0.25);
  const A = tarif ? [
    () => `Ihr Tarif sieht für Implantate eine Erstattung nur bis zur Höhe einer konventionellen Brückenversorgung vor. Wir erstatten daher ${eur(vergleich)}.`,
    () => `Nach den Tarifbedingungen ist die Erstattung implantologischer Leistungen auf die Kosten einer gleichwertigen konventionellen Versorgung begrenzt. Anerkannt werden ${eur(vergleich)}.`,
  ] : [
    () => `Eine konventionelle Brückenversorgung wäre in diesem Fall ausreichend gewesen. Wir erstatten die Kosten dieser Alternative in Höhe von ${eur(vergleich)}.`,
    () => `Die Implantation in regio ${z} war nach Auffassung unseres Beratungszahnarztes nicht notwendig, da eine Brücke möglich war. Wir legen die Kosten einer Brücke zugrunde.`,
    () => `Die Versorgung mit einem Implantat ist im Vergleich zu einer Brücke deutlich teurer. Wir beteiligen uns in Höhe der kostengünstigeren Versorgung (${eur(vergleich)}).`,
  ];
  return {
    eids: tarif ? ['E-IMPLANTAT-STATT-BRUECKE', 'E-TARIF-AUSSCHLUSS'] : ['E-IMPLANTAT-STATT-BRUECKE'], positionen: ps, kuerzung: kz, absatz: pick(A)(),
    empfehlung: tarif ? 'patient_informieren' : 'widersprechen',
    kern: tarif ? 'Die Begrenzung auf Brückenkosten ergibt sich aus dem Tarif; keine gebührenrechtliche Stellungnahme, den Patienten informieren.'
      : 'Medizinisch notwendig ist jede nach Befund vertretbare Behandlung; der Versicherer darf nicht auf die billigere Brücke verweisen, wenn die Implantatlösung vertretbar war (gesunde Nachbarzähne), daher widersprechen.',
    kurz: `Implantat statt Brücke (${tarif ? 'Tarif, Patient informieren' : 'widersprechen'})`,
    belege: [...belegeVon('E-IMPLANTAT-STATT-BRUECKE'), 'P-GOZ-9000-9010', ...(tarif ? belegeVon('E-TARIF-AUSSCHLUSS') : [])],
    kontext: 'Nachbarzähne kariesfrei und unversorgt; Implantat wurde gewählt, um sie nicht beschleifen zu müssen.', tags: ['implantat', tarif ? 'tarif' : 'alternative'], schwer: 'mittel', ganz: true,
  };
};

// --- Implantat-Anzahl
S['E-IMPLANTAT-ANZAHL'] = (ctx) => {
  const n = pick([6, 6, 8]);
  const ok = n === 8 ? 6 : 4;
  const ps = [pos('GOZ 9000', 2.3, 1), pos('GOZ 9010', 2.3, n), sach('Material (§ 4 Abs. 3 GOZ)', n * int(260, 340), { bezeichnung: `${n} Implantate` })];
  const kz = r2(((ps[1].betrag + ps[2].betrag) * (n - ok)) / n);
  const A = [
    () => `Für die geplante festsitzende Versorgung im Oberkiefer hätten ${ok} Implantate ausgereicht. Die Kosten für ${n - ok} weitere Implantate sind medizinisch nicht notwendig.`,
    () => `Unser Gutachter hält ${n} Implantate für die gewählte Suprakonstruktion für zu viel. Wir erstatten anteilig für ${ok} Implantate; ${eur(kz)} sind nicht erstattungsfähig.`,
  ];
  return {
    eids: ['E-IMPLANTAT-ANZAHL'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'pruefen',
    kern: `Ob ${n} Implantate für die gewählte Suprakonstruktion fachlich vertretbar waren, ist anhand von Planung, Knochenangebot und Leitlinienlage zu prüfen; nur mit belegter Begründung widersprechen, der Patient kann das Gutachten nach § 202 VVG anfordern.`,
    kurz: `Implantatanzahl ${n} statt ${ok} (prüfen)`, belege: [...belegeVon('E-IMPLANTAT-ANZAHL'), 'P-GOZ-9000-9010', 'F-PKV-202'],
    kontext: `Geplant war eine festsitzende Brücke im Oberkiefer auf ${n} Implantaten; die Begründung der Zahl steht nur knapp im Planungsbogen.`, tags: ['implantat', 'anzahl'], schwer: 'schwer',
  };
};

// --- Übermaß
S['E-UEBERMASS-KOSTEN'] = (ctx) => {
  const ps = [pos('GOZ 2210', 3.0, 2, { begruendung: 'kurze klinische Kronen, ungünstige parodontale Verhältnisse' }), pos('GOZ 2197', 2.3, 2), sach('Labor (§ 9 GOZ)', int(700, 1300) + int(0, 99) / 100)];
  const proz = pick([10, 15, 20, 25]);
  const kz = r2((summe(ps) * proz) / 100);
  const A = [
    () => `Die Aufwendungen übersteigen das angemessene Maß. Wir setzen die Erstattung um ${proz} % auf einen angemessenen Betrag herab (§ 5 Abs. 2 MB/KK).`,
    () => `Im Vergleich mit ähnlichen Behandlungen ist der Rechnungsbetrag auffällig hoch. Wir erstatten einen um ${proz} % geminderten Betrag.`,
    () => `Die Gesamtkosten stehen nach unserer Auffassung nicht in einem angemessenen Verhältnis zur erbrachten Leistung. Wir kürzen pauschal um ${eur(kz)}.`,
  ];
  return {
    eids: ['E-UEBERMASS-KOSTEN'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'widersprechen',
    kern: 'Eine pauschale Kürzung wegen „Übermaß“ setzt ein darlegbares auffälliges Missverhältnis voraus; ein solches ist weder dargelegt noch erkennbar, daher widersprechen.',
    kurz: `Übermaß pauschal ${proz} % (widersprechen)`, belege: belegeVon('E-UEBERMASS-KOSTEN'), kontext: 'Rechnung GOZ-konform, Faktoren begründet, Laborrechnung vollständig belegt.', tags: ['uebermass'], schwer: 'mittel',
  };
};

// --- Methode nicht anerkannt
S['E-METHODE-NICHT-ANERKANNT'] = (ctx) => {
  const w = V(ctx);
  const ps = [pos('GOZ 3030', 2.3, 1, { zahn: pick([38, 48, 37, 47]), bezeichnung: 'Ausräumung des Kieferknochens bei NICO-Verdacht' }), pos('GOÄ 5370', 1.8, 1)];
  const kz = summe(ps);
  const A = [
    () => `Die angewandte Methode zur Diagnostik und Behandlung einer sogenannten NICO ist wissenschaftlich nicht allgemein anerkannt. Die Aufwendungen sind ${w.nef}.`,
    () => `Für die Behandlung einer vermuteten Kieferostitis (NICO) fehlt der Nachweis einer schulmedizinisch anerkannten Methode${ctx.kt === 'Beihilfe' ? '' : ' (§ 4 Abs. 6 MB/KK)'}. Wir können die Kosten nicht übernehmen.`,
  ];
  return {
    eids: ['E-METHODE-NICHT-ANERKANNT'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: 'NICO-Diagnostik und -Behandlung gelten nach Beratungsforum als nicht medizinisch notwendig; keine Stellungnahme, den Patienten informieren (gegebenenfalls Verlangensleistung).',
    kurz: 'NICO-Methode (Patient informieren)', belege: [...belegeVon('E-METHODE-NICHT-ANERKANNT'), 'B-32'], kontext: 'Behandlung wegen NICO-Verdacht ohne weiteren pathologischen Befund.', tags: ['methode', 'nico'], schwer: 'leicht', ganz: true,
  };
};

// --- Unterlagen / Gutachten
S['E-UNTERLAGEN-GUTACHTEN'] = (ctx) => {
  const ps = [pos('GOZ 2210', 2.3, 2), sach('Labor (§ 9 GOZ)', int(500, 1100) + int(0, 99) / 100), pos('GOZ 0010', 2.3)];
  const kz = r2(ps[0].betrag + ps[1].betrag);
  const was = pick(['die Röntgenaufnahmen vor Behandlungsbeginn', 'den Heil- und Kostenplan sowie die Röntgenbilder', 'die vollständige Behandlungsdokumentation einschließlich Röntgenbildern', 'Befundbericht und Röntgenaufnahmen']);
  const A = [
    () => `Zur Prüfung unserer Leistungspflicht benötigen wir ${was}. Bitte veranlassen Sie die Übersendung durch die behandelnde Praxis. Den Betrag von ${eur(kz)} stellen wir bis dahin zurück.`,
    () => `Die Rechnung wird derzeit von unserem beratenden Zahnarzt geprüft. Hierfür bitten wir um ${was}. Bis zum Eingang bleiben ${eur(kz)} offen.`,
    () => `Für eine abschließende Bewertung der Kronenversorgung fehlen uns ${was}. Ohne diese Unterlagen ist eine Erstattung von ${eur(kz)} derzeit nicht möglich.`,
  ];
  return {
    eids: ['E-UNTERLAGEN-GUTACHTEN'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: 'Die Prüfung durch einen Beratungszahnarzt ist zulässig; Unterlagen gibt die Praxis nur mit Schweigepflichtentbindung des Patienten heraus, den Patienten informieren und auf sein Recht auf das Gutachten nach § 202 VVG hinweisen.',
    kurz: 'Unterlagen angefordert (Patient informieren)', belege: [...belegeVon('E-UNTERLAGEN-GUTACHTEN'), 'F-PKV-202', 'F-ZA-630G'].filter((x) => ctx.kt !== 'Beihilfe' || !['F-PKV-202', 'R-VVG-202', 'T-PATIENT-ANFRAGE-202', 'R-VVG-14-2'].includes(x)),
    kontext: 'Eine Schweigepflichtentbindung des Patienten liegt der Praxis noch nicht vor.', tags: ['unterlagen'], schwer: 'leicht', ganz: true,
  };
};

// --- Ganze Erstattung zurückgehalten
S['E-TEILKUERZUNG-ZURUECKBEHALTEN'] = (ctx) => {
  const z = pick(MOLAR);
  const ps = [pos('GOZ 0010', 2.3), pos('GOZ 2410', 2.3, 3, { zahn: z }), pos('GOZ 2300a', 2.3, 1, { zahn: z, bezeichnung: 'Entfernung einer definitiven Wurzelkanalfüllung (entsprechend)' }), pos('GOÄ 5000', 1.8, 2)];
  const kz = summe(ps);
  const A = [
    () => `Die analog berechnete Position 2300a wird derzeit fachlich geprüft. Wir werden über die Erstattung der gesamten Rechnung nach Abschluss unserer Prüfung entscheiden.`,
    () => `Wegen offener Fragen zur Position 2300a können wir die Rechnung über ${eur(kz)} erst nach Abschluss der zahnärztlichen Prüfung bearbeiten.`,
  ];
  return {
    eids: ['E-TEILKUERZUNG-ZURUECKBEHALTEN'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: 'Unstrittige Positionen (0010, 2410, GOÄ 5000) dürfen nicht zurückgehalten werden; den Patienten informieren, dass er die Zahlung der unstrittigen Beträge bzw. eine Abschlagszahlung nach § 14 VVG verlangen kann.',
    kurz: 'ganze Erstattung zurückgehalten (Patient informieren)', belege: [...belegeVon('E-TEILKUERZUNG-ZURUECKBEHALTEN'), 'F-PKV-14-FAELLIGKEIT', 'T-PATIENT-NAECHSTE-SCHRITTE'],
    kontext: 'Nur die Analogposition 2300a ist strittig; die übrigen Positionen sind Standardleistungen.', tags: ['zurueckbehalten'], schwer: 'mittel', ganz: true,
  };
};

// --- Tarif
S['E-TARIF-AUSSCHLUSS'] = (ctx) => {
  const v = pick(['prozent', 'inlay', 'prozent']);
  let ps, kz, A, kern;
  if (v === 'prozent') {
    ps = [pos('GOZ 2210', 2.3, 1, { zahn: pick(ALLZ) }), sach('Labor (§ 9 GOZ)', int(300, 700) + int(0, 99) / 100)];
    const q = pick([60, 65, 70, 75, 80]);
    kz = r2((summe(ps) * (100 - q)) / 100);
    A = [() => `Gemäß Ihrem Tarif erstatten wir Aufwendungen für Zahnersatz zu ${q} %. Der verbleibende Anteil von ${eur(kz)} ist nicht versichert.`, () => `Für Kronen sieht Ihr Tarif einen Erstattungssatz von ${q} % vor. Daraus ergibt sich ein Eigenanteil von ${eur(kz)}.`, () => `Die Leistung wurde tarifgemäß mit ${q} % erstattet; ${eur(kz)} verbleiben bei Ihnen.`];
    kern = `Die Erstattung von ${q} % für Zahnersatz ist eine tarifliche Regelung und berührt die Rechnung nicht; keine Stellungnahme, den Patienten informieren.`;
  } else {
    ps = [pos('GOZ 2170', 2.3, 1, { zahn: pick(SZ) }), sach('Labor (§ 9 GOZ)', int(260, 520) + int(0, 99) / 100)];
    kz = summe(ps);
    A = [() => `Einlagefüllungen sind nach Ihrem Tarif vom Versicherungsschutz ausgeschlossen. Eine Erstattung ist daher nicht möglich.`, () => `Ihr Tarif umfasst keine Leistungen für Inlays. Wir bitten um Verständnis, dass wir die Rechnung über ${eur(kz)} nicht erstatten können.`];
    kern = 'Der Leistungsausschluss für Inlays ist eine Tariffrage; keine gebührenrechtliche Stellungnahme, den Patienten informieren, dass Rechnung und Erstattung getrennt sind.';
  }
  return {
    eids: ['E-TARIF-AUSSCHLUSS'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'patient_informieren', kern,
    kurz: 'Tarifbegrenzung (Patient informieren)', belege: [...belegeVon('E-TARIF-AUSSCHLUSS'), ctx.kt === 'Zusatz' ? 'T-PATIENT-WARUM-ZUSATZ' : 'T-PATIENT-WARUM-PKV'],
    kontext: 'Rechnung GOZ-konform; die Kürzung beruht laut Schreiben allein auf dem Tarif.', tags: ['tarif', v], schwer: 'leicht', ganz: v === 'inlay',
  };
};

// --- HKP-Gebühr
S['E-HKP-GEBUEHR'] = (ctx) => {
  const nr = pick(['GOZ 0030', 'GOZ 0040']);
  const p = pos(nr, 2.3, 1);
  const ps = [p, pos('GOZ 0010', 2.3)];
  const A = [
    () => `Die Kosten für die Erstellung eines Heil- und Kostenplans (${nr}) sind nach Ihrem Tarif nicht erstattungsfähig.`,
    () => `Gebühren für Heil- und Kostenpläne gehören nicht zum versicherten Leistungsumfang Ihres Tarifs. ${nr} bleibt daher unberücksichtigt.`,
    () => `Wir erstatten die Untersuchung; die Planungsgebühr nach ${nr} in Höhe von ${eur(p.betrag)} ist tariflich nicht vorgesehen.`,
  ];
  return {
    eids: ['E-HKP-GEBUEHR'], positionen: ps, kuerzung: p.betrag, absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: `Die HKP-Gebühr ${nr} ist berechenbar, aber tariflich nicht erstattet; keine Stellungnahme, den Patienten informieren, dass die Gebühr geschuldet bleibt.`,
    kurz: `${nr} tariflich nicht erstattet (Patient informieren)`, belege: [...belegeVon('E-HKP-GEBUEHR'), 'P-GOZ-0030-0040'].filter((x) => !['R-BBHV-14', 'R-BBHV-15a-4'].includes(x)),
    kontext: 'Heil- und Kostenplan für Brückenversorgung erstellt.', tags: ['hkp', 'tarif'], schwer: 'leicht',
  };
};

// --- Beihilfe: Material/Labor
S['E-BH-MATERIAL-LABOR'] = (ctx) => {
  const land = ctx.land;
  const z = pick(ALLZ);
  const lab = r2(int(260, 900) + int(0, 99) / 100);
  const mat = r2(int(15, 60) + int(0, 99) / 100);
  let ps = [pos('GOZ 2210', 2.3, 1, { zahn: z }), sach('Labor (§ 9 GOZ)', lab), sach('Material (§ 4 Abs. 3 GOZ)', mat)];
  let kz, A, empf = 'patient_informieren', kern, kontext, v = 'regel';
  const ML = r2(lab + mat);
  if (land === 'Bund') {
    v = pick(['regel', 'pauschal', 'pauschal_falsch', 'kind']);
    if (v === 'regel') { kz = r2(ML * 0.2); A = [() => `Material- und Laborkosten sind nach § 16 Abs. 1 BBhV zu 80 % beihilfefähig. Von ${eur(ML)} wurden daher ${eur(ML - kz)} berücksichtigt.`, () => `Die Auslagen sowie Material- und Laborkosten (${eur(ML)}) sind nur zu 80 % beihilfefähig (§ 16 Abs. 1 BBhV).`]; kern = 'Die Minderung auf 80 % ist Verordnungsrecht und kein Gebührenstreit; den Patienten informieren.'; kontext = 'Patient erwachsen, Laborrechnung liegt bei.'; }
    else if (v === 'pauschal') { ps = [pos('GOZ 2210', 2.3, 1, { zahn: z }), sach('Material- und Laborkosten (ohne Einzelnachweis)', ML)]; const tot = summe(ps); kz = r2(tot * 0.4 * 0.2); A = [() => `Da der Anteil der Material- und Laborkosten nicht nachgewiesen ist, werden nach § 16 Abs. 2 BBhV 40 % des Rechnungsbetrags als solche angesetzt und davon 80 % als beihilfefähig berücksichtigt.`]; kern = 'Ohne Nachweis des Material- und Laboranteils greift die 40-%-Pauschale; die Praxis kann die Laborrechnung nachreichen, sonst Patient informieren.'; kontext = 'Die Laborrechnung wurde nicht mit eingereicht; die Rechnung weist Material und Labor nur als Summe aus.'; }
    else if (v === 'pauschal_falsch') { const tot = summe(ps); kz = r2(tot * 0.4 * 0.2); A = [() => `Der Anteil der Material- und Laborkosten ist nicht nachgewiesen. Gemäß § 16 Abs. 2 BBhV setzen wir 40 % des Gesamtbetrags als Material- und Laborkosten an, davon sind 80 % beihilfefähig.`]; empf = 'widersprechen'; kern = 'Die Material- und Laborkosten sind mit Laborrechnung einzeln nachgewiesen; die 40-%-Pauschale ist falsch angewandt, der Patient sollte mit Hinweis auf den Nachweis Widerspruch einlegen.'; kontext = 'Laborrechnung und Materialaufstellung lagen dem Beihilfeantrag bei.'; }
    else { kz = r2(ML * 0.2); A = [() => `Material- und Laborkosten sind nach § 16 Abs. 1 BBhV zu 80 % beihilfefähig; berücksichtigt wurden ${eur(ML - kz)}.`]; empf = 'widersprechen'; kern = 'Die versicherte Person ist unter 18 Jahre alt; die 80-%-Begrenzung gilt dann nicht, der Patient sollte Widerspruch einlegen.'; kontext = 'Behandelt wurde ein 15-jähriges Kind des Beihilfeberechtigten.'; }
  } else if (land === 'Bayern') {
    v = pick(['regel', 'falsch_0050']);
    if (v === 'falsch_0050') { const mm = r2(int(20, 45) + int(0, 99) / 100); ps = [pos('GOZ 0050', 2.3, 2), sach('Material (§ 4 Abs. 3 GOZ)', mm, { bezeichnung: 'Abform- und Modellmaterial' })]; kz = r2(mm * 0.4); A = [() => `Material- und Laborkosten sind nach § 14 BayBhV zu 60 % beihilfefähig. Von ${eur(mm)} wurden ${eur(mm - kz)} berücksichtigt.`]; empf = 'widersprechen'; kern = 'Die 60-%-Regel gilt nur für Material und Labor bei GOZ 2150–2320 sowie den Abschnitten F und K; das Abformmaterial zu 0050 fällt nicht darunter, daher sollte der Patient Widerspruch einlegen.'; kontext = 'Situationsmodelle zur Diagnostik, keine prothetische Leistung.'; }
    else { kz = r2(ML * 0.4); A = [() => `Nach § 14 BayBhV sind Material- und Laborkosten bei Kronen und Zahnersatz zu 60 % beihilfefähig. Nicht beihilfefähig sind daher ${eur(kz)}.`, () => `Die Material- und Laborkosten zu GOZ 2210 (${eur(ML)}) wurden gemäß § 14 BayBhV mit 60 % berücksichtigt.`]; kern = 'Die Begrenzung auf 60 % für Material und Labor bei Kronen ist bayerisches Beihilferecht; den Patienten informieren.'; kontext = 'Krone mit Laborrechnung, Patient erwachsen.'; }
  } else if (land === 'NRW') {
    ps = [pos('GOZ 2210', 2.3, 1, { zahn: z }), sach('Labor (§ 9 GOZ)', lab)];
    kz = r2(lab * 0.3); A = [() => `Zahntechnische Leistungen bei Kronen sind nach § 4 Abs. 2 Buchst. c BVO NRW zu 70 % beihilfefähig. Von ${eur(lab)} wurden ${eur(lab - kz)} anerkannt.`, () => `Die Laborkosten der Kronenversorgung sind nur zu 70 % beihilfefähig (§ 4 Abs. 2 BVO NRW); ${eur(kz)} bleiben unberücksichtigt.`];
    kern = 'Die 70-%-Grenze für zahntechnische Leistungen bei Kronen ergibt sich aus der BVO NRW; den Patienten informieren.'; kontext = 'Krone mit Fremdlaborrechnung.';
  } else {
    v = pick(['regel', 'kind']);
    kz = r2(ML * 0.3);
    A = [() => `Auslagen, Material- und Laborkosten mindern sich nach § 11 Abs. 5 BVO BW um einen Selbstbehalt von 30 %. Der Selbstbehalt beträgt ${eur(kz)}.`, () => `Auf die Material- und Laborkosten von ${eur(ML)} wurde der Selbstbehalt von 30 % angerechnet (§ 11 Abs. 5 BVO BW).`];
    if (v === 'kind') { empf = 'widersprechen'; kern = 'Der Selbstbehalt gilt nicht für Personen unter 18 Jahren; der Patient sollte Widerspruch einlegen.'; kontext = 'Behandelt wurde ein 16-jähriges Kind.'; }
    else { kern = 'Der Selbstbehalt von 30 % auf Material und Labor ist Landesrecht (seit 2026); den Patienten informieren.'; kontext = 'Patient erwachsen.'; }
  }
  const bid = `BH-${BH_KEY[land]}-MATERIAL-LABOR`;
  return {
    eids: ['E-BH-MATERIAL-LABOR'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: empf, kern,
    kurz: `Material/Labor ${land} (${empf === 'widersprechen' ? 'falsch angewandt' : 'Patient informieren'})`,
    belege: [...belegeVon('E-BH-MATERIAL-LABOR'), bid, ...(ALLE[bid].recht_ids || []), 'BH-BUND-INNENVERHAELTNIS'],
    kontext, tags: ['beihilfe', 'material_labor', v], schwer: empf === 'widersprechen' ? 'schwer' : 'leicht',
  };
};

// --- Beihilfe: Implantate
S['E-BH-IMPLANTAT'] = (ctx) => {
  const land = ctx.land;
  const n = land === 'Bayern' ? 3 : land === 'NRW' ? pick([1, 1, 2]) : pick([1, 2, 2, 3]);
  const q = pick([3, 4]);
  const zs = [1, 2, 3].slice(0, n).map((i) => q * 10 + 4 + i);
  const ps = [pos('GOZ 9000', 2.3, 1), pos('GOZ 9010', 2.3, n), sach('Material (§ 4 Abs. 3 GOZ)', n * (land === 'NRW' ? int(560, 720) : int(280, 360)), { bezeichnung: `${n} Implantat${n > 1 ? 'e' : ''}${land === 'NRW' ? ' mit Aufbauteilen' : ''}` }), pos('GOZ 0530', 1.0, 1)];
  if (land === 'NRW') ps.push(pos('GOÄ 5370', 1.8, 1), pos('GOZ 9040', 2.3, n));
  const K = summe(ps);
  let kz, A, empf = 'patient_informieren', kern, kontext, v = 'regel';
  if (land === 'Bund') {
    v = pick(['regel', 'indikation']);
    kz = r2(K * 0.5);
    A = [() => `Implantologische Leistungen sind mangels Indikation nach § 15 Abs. 1 BBhV nur zu 50 % beihilfefähig (§ 15 Abs. 2 BBhV).`, () => `Eine der in § 15 Abs. 1 BBhV genannten Indikationen liegt nicht vor. Die Aufwendungen für die Implantate (${eur(K)}) sind daher zur Hälfte beihilfefähig.`];
    if (v === 'indikation') { empf = 'widersprechen'; kern = 'Es liegt eine Indikation nach § 15 Abs. 1 BBhV vor (großer Kieferdefekt nach Tumoroperation); die Implantatleistungen sind voll beihilfefähig, die Praxis bescheinigt den Befund für den Widerspruch des Patienten.'; kontext = 'Befund: Kieferdefekt nach Tumorresektion, im Arztbrief dokumentiert.'; }
    else { kern = 'Ohne Indikation nach § 15 Abs. 1 BBhV sind Implantatleistungen nur zu 50 % beihilfefähig; den Patienten informieren.'; kontext = 'Einzelzahnlücke ohne besondere Indikation.'; }
  } else if (land === 'NRW') {
    v = pick(['regel', 'vorab']);
    kz = r2(Math.max(K - 1000 * n, 0));
    A = [() => `Implantate sind nach § 4 Abs. 2 Buchst. b BVO NRW pauschal mit bis zu 1.000 Euro je Implantat beihilfefähig. Bei ${n} Implantat${n > 1 ? 'en' : ''} sind das ${eur(1000 * n)}.`, () => `Für implantologische Leistungen gilt eine Pauschale je Implantat (§ 4 Abs. 2 BVO NRW). Mit ihr sind alle zahnärztlichen und chirurgischen Kosten einschließlich Material abgegolten.`];
    if (v === 'vorab') { empf = 'widersprechen'; kern = 'Für die Indikation lag vor Behandlungsbeginn die amtszahnärztliche Voranerkennung vor; dann sind die vollen Kosten beihilfefähig, der Patient sollte unter Vorlage der Voranerkennung Widerspruch einlegen.'; kontext = 'Voranerkennung durch Gutachten des Amtszahnarztes lag vor Behandlungsbeginn vor (zahnloser Unterkiefer).'; }
    else { kern = 'Ohne voranerkannte Indikation gilt in NRW die Pauschale von 1.000 Euro je Implantat; den Patienten informieren.'; kontext = 'Keine Voranerkennung beantragt.'; }
  } else if (land === 'Bayern') {
    kz = r2(K / 3);
    A = [() => `Nach § 17 BayBhV sind ohne Indikation mehr als zwei Implantate je Kieferhälfte nicht beihilfefähig. Die Gesamtkosten wurden anteilig um ein Drittel gemindert.`, () => `In der betroffenen Kieferhälfte wurden drei Implantate gesetzt. Beihilfefähig sind ohne besondere Indikation höchstens zwei; die Aufwendungen werden entsprechend gekürzt (§ 17 BayBhV).`];
    kern = 'Ohne Indikation sind nach bayerischem Recht höchstens zwei Implantate je Kieferhälfte beihilfefähig und die Kosten anteilig zu mindern; den Patienten informieren.'; kontext = `Drei Implantate in Quadrant ${q}, keine besondere Indikation.`;
  } else {
    v = pick(['regel', 'bescheinigung']);
    kz = r2(K * 0.25);
    A = [() => `Implantatleistungen mindern sich nach § 11 Abs. 4 BVO BW um einen Selbstbehalt von 25 %. Der Selbstbehalt beträgt ${eur(kz)}.`, () => `Auf die Aufwendungen für Implantate (${eur(K)}) wurde der Selbstbehalt von 25 % angerechnet.`];
    if (v === 'bescheinigung') { empf = 'widersprechen'; kern = 'Mit zahnärztlicher Bescheinigung einer Indikation entfällt der Selbstbehalt (§ 11 Abs. 7 BVO BW); die Praxis stellt die Bescheinigung aus, der Patient legt Widerspruch ein.'; kontext = 'Generalisierte Nichtanlage von Zähnen; eine zahnärztliche Bescheinigung wurde dem Antrag beigefügt.'; }
    else { kern = 'Der Selbstbehalt von 25 % auf Implantatleistungen ist Landesrecht; den Patienten informieren.'; kontext = 'Keine Indikation; Behandlung 2026 begonnen.'; }
  }
  const bid = `BH-${BH_KEY[land]}-IMPLANTATE`;
  return {
    eids: ['E-BH-IMPLANTAT'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: empf, kern,
    kurz: `Implantate ${land} (${empf})`, belege: [...belegeVon('E-BH-IMPLANTAT'), bid, ...(ALLE[bid].recht_ids || []), ...(land === 'NRW' ? ['BH-NRW-HKP-VORANERKENNUNG'] : [])],
    kontext: kontext + ` Implantate regio ${zs.join(', ')}.`, tags: ['beihilfe', 'implantat', v], schwer: empf === 'widersprechen' ? 'mittel' : 'leicht',
  };
};

// --- Beihilfe: Funktionsanalyse (Bund)
S['E-BH-FUNKTIONSANALYSE'] = (ctx) => {
  const mit = chance(0.5);
  const ps = [pos('GOZ 8000', 2.3, 1), pos('GOZ 8010', 2.3, 2)];
  if (mit) ps.push(pos('GOZ 7010', 2.3, 1));
  const kz = r2(ps[0].betrag + ps[1].betrag);
  const A = [
    () => `Funktionsanalytische Leistungen (GOZ 8000 ff.) sind nicht beihilfefähig, da keine Indikation nach § 15b BBhV vorliegt.`,
    () => `Für die Funktionsanalyse wurde keine der in § 15b BBhV genannten Indikationen nachgewiesen. Die Aufwendungen von ${eur(kz)} können nicht berücksichtigt werden.`,
  ];
  return {
    eids: ['E-BH-FUNKTIONSANALYSE'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: mit ? 'widersprechen' : 'patient_informieren',
    kern: mit ? 'Die Funktionsanalyse diente der Herstellung eines Aufbissbehelfs mit adjustierter Oberfläche (7010); das ist eine Indikation nach § 15b BBhV, die Praxis benennt sie mit Befund für den Widerspruch.'
      : 'Keine der Indikationen nach § 15b BBhV ist dokumentiert; den Patienten informieren, dass die Leistung geschuldet bleibt.',
    kurz: `Funktionsanalyse Bund (${mit ? 'Indikation vorhanden' : 'Patient informieren'})`, belege: [...belegeVon('E-BH-FUNKTIONSANALYSE'), 'BH-BUND-FUNKTIONSANALYSE', 'P-GOZ-8000'],
    kontext: mit ? 'Aufbissbehelf mit adjustierter Oberfläche (GOZ 7010) auf derselben Rechnung, Kiefergelenkbefund dokumentiert.' : 'Funktionsanalyse vor Kronenversorgung eines einzelnen Zahnes, keine Kiefergelenkerkrankung dokumentiert.',
    tags: ['beihilfe', 'funktionsanalyse'], schwer: 'mittel',
  };
};

// --- Beihilfe: KFO Erwachsene
S['E-BH-KFO-ERWACHSENE'] = (ctx) => {
  const ps = [pos('GOZ 6010', 2.3, 1), pos('GOZ 6100', 2.3, int(12, 20))];
  const kz = summe(ps);
  const norm = ctx.land === 'BW' ? '§ 11 Abs. 2 BVO BW' : '§ 15a Abs. 1 BBhV';
  const A = [
    () => `Kieferorthopädische Leistungen bei Erwachsenen sind nur nach vorheriger Zustimmung beihilfefähig (${norm}). Eine solche Zustimmung lag nicht vor.`,
    () => `Die kieferorthopädische Behandlung begann nach Vollendung des 18. Lebensjahres. Ohne vorherige Anerkennung auf Grundlage eines Heil- und Kostenplans sind die Aufwendungen nicht beihilfefähig.`,
  ];
  return {
    eids: ['E-BH-KFO-ERWACHSENE'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: 'Die erforderliche vorherige Zustimmung fehlt und eine Ausnahme (schwere Kieferanomalie mit Kieferchirurgie) liegt nicht vor; den Patienten informieren und künftig vorab einen Heil- und Kostenplan einreichen lassen.',
    kurz: 'KFO Erwachsene ohne Zustimmung (Patient informieren)', belege: [...belegeVon('E-BH-KFO-ERWACHSENE'), `BH-${BH_KEY[ctx.land]}-KFO`].filter((x) => ctx.land === 'BW' ? x !== 'R-BBHV-15a-1' : x !== 'R-BVOBW-11-2'),
    kontext: 'Patientin 34 Jahre, Behandlungsbeginn ohne vorherigen Antrag; keine kieferchirurgische Behandlung.', tags: ['beihilfe', 'kfo'], schwer: 'leicht', ganz: true,
  };
};

// --- Beihilfe: Anwärter
S['E-BH-ANWAERTER'] = (ctx) => {
  const ps = [pos('GOZ 2210', 2.3, 1, { zahn: pick(ALLZ) }), sach('Labor (§ 9 GOZ)', int(280, 620) + int(0, 99) / 100)];
  const kz = summe(ps);
  const A = [
    () => `Während des Vorbereitungsdienstes sind Aufwendungen für Zahnersatz, Inlays und Kronen nicht beihilfefähig. Die Kosten der Krone können daher nicht berücksichtigt werden.`,
    () => `Die Beihilfeberechtigung im Vorbereitungsdienst umfasst keine Kronenversorgung. Ein Unfall oder eine mindestens dreijährige ununterbrochene Tätigkeit im öffentlichen Dienst ist nicht nachgewiesen.`,
  ];
  return {
    eids: ['E-BH-ANWAERTER'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: 'Im Vorbereitungsdienst sind Kronen ohne Unfall bzw. drei Jahre öffentlichen Dienst nicht beihilfefähig; den Patienten informieren, die Rechnung bleibt unverändert.',
    kurz: 'Anwärter Krone (Patient informieren)', belege: [...belegeVon('E-BH-ANWAERTER'), 'BH-BUND-ANWAERTER', 'BH-BUND-INNENVERHAELTNIS'],
    kontext: 'Patient ist Anwärter im ersten Jahr; kein Unfall.', tags: ['beihilfe', 'anwaerter'], schwer: 'leicht', ganz: true,
  };
};

// --- Zusatz: Wartezeit, angeraten, Staffel, fehlende Zähne, Anzeigepflicht
function zzPositionen() {
  const z = pick(ALLZ);
  return [pos(pick(['GOZ 2210', 'GOZ 2220']), 2.3, 1, { zahn: z }), sach('Labor (§ 9 GOZ)', int(280, 720) + int(0, 99) / 100), pos('GOZ 2197', 2.3, 1, { zahn: z })];
}
S['E-ZZ-WARTEZEIT'] = (ctx) => {
  const ps = zzPositionen();
  const mon = 8;
  const falsch = chance(0.4);
  const beh = ctx.behandlung;
  const vb = falsch ? plusTage(beh, -int(270, 330)) : plusTage(beh, -int(60, 200));
  const vbs = dstr(tag(vb.getUTCFullYear(), vb.getUTCMonth() + 1, 1));
  const A = [
    () => `Ihr Versicherungsschutz begann am ${vbs}. Für Zahnersatz gilt eine Wartezeit von ${mon} Monaten. Die Behandlung begann innerhalb der Wartezeit; ein Leistungsanspruch besteht nicht.`,
    () => `Die Behandlung wurde vor Ablauf der tariflichen Wartezeit von ${mon} Monaten (Versicherungsbeginn ${vbs}) begonnen. Wir können daher leider keine Leistung erbringen.`,
    () => `Nach § 1 Abs. 2 MB/KK beginnt der Versicherungsfall mit der Heilbehandlung. Diese lag innerhalb der Wartezeit von ${mon} Monaten ab dem ${vbs}.`,
  ];
  return {
    eids: ['E-ZZ-WARTEZEIT'], positionen: ps, kuerzung: summe(ps), absatz: pick(A)(), empfehlung: falsch ? 'widersprechen' : 'patient_informieren',
    kern: falsch ? `Die erste Untersuchung und Diagnose lag laut Kartei erst nach Ablauf der Wartezeit (Beginn ${vbs} plus ${mon} Monate); der Patient sollte widersprechen, die Praxis bescheinigt nur die Karteidaten.`
      : 'Die Heilbehandlung begann innerhalb der Wartezeit; keine gebührenrechtliche Stellungnahme, den Patienten informieren und auf Wunsch die Karteidaten bescheinigen.',
    kurz: `Wartezeit (${falsch ? 'Daten widerlegen' : 'Patient informieren'})`, belege: [...belegeVon('E-ZZ-WARTEZEIT'), 'F-ZZ-WARTEZEIT-GESETZ', 'T-PATIENT-ZUSATZ-KARTEIDATEN'],
    kontext: falsch ? `Laut Kartei erste Untersuchung mit Befund am ${dstr(plusTage(beh, -int(5, 20)))}.` : `Laut Kartei erste Befundung des Zahnes am ${dstr(plusTage(vb, int(20, 40)))}.`,
    tags: ['zusatz', 'wartezeit'], schwer: falsch ? 'mittel' : 'leicht', ganz: true,
  };
};
S['E-ZZ-ANGERATEN'] = (ctx) => {
  const ps = zzPositionen();
  const falsch = chance(0.4);
  const vb = plusTage(ctx.behandlung, -int(120, 400));
  const vbs = dstr(tag(vb.getUTCFullYear(), vb.getUTCMonth() + 1, 1));
  const A = [
    () => `Die Behandlung war bei Vertragsschluss (${vbs}) bereits angeraten bzw. beabsichtigt. Für bereits angeratene Behandlungen besteht kein Versicherungsschutz.`,
    () => `Nach den uns vorliegenden Unterlagen wurde der Behandlungsbedarf bereits vor Versicherungsbeginn am ${vbs} festgestellt. Eine Leistung ist daher ausgeschlossen.`,
    () => `Aus dem Röntgenbefund vor dem ${vbs} ergibt sich, dass die Versorgung schon vor Vertragsbeginn erforderlich war. Wir lehnen die Erstattung ab.`,
  ];
  return {
    eids: ['E-ZZ-ANGERATEN'], positionen: ps, kuerzung: summe(ps), absatz: pick(A)(), empfehlung: falsch ? 'widersprechen' : 'patient_informieren',
    kern: falsch ? 'Laut Kartei wurde die Behandlung erst nach Vertragsbeginn wegen einer neuen Fraktur angeraten; der Patient sollte widersprechen, die Praxis bescheinigt nur die dokumentierten Daten.'
      : 'Die Behandlung war laut Kartei vor Vertragsbeginn angeraten; keine Stellungnahme, den Patienten informieren und nur die dokumentierten Daten bescheinigen.',
    kurz: `bereits angeraten (${falsch ? 'Daten widerlegen' : 'Patient informieren'})`, belege: [...belegeVon('E-ZZ-ANGERATEN'), 'T-PATIENT-ZUSATZ-KARTEIDATEN'],
    kontext: falsch ? `Laut Kartei: Zahn bei Kontrolle vor ${vbs} ohne Befund; Höckerfraktur erstmals ${dstr(plusTage(vb, int(40, 90)))} dokumentiert.` : `Laut Kartei: Röntgenbefund mit Behandlungsempfehlung ${dstr(plusTage(vb, -int(20, 90)))}.`,
    tags: ['zusatz', 'angeraten'], schwer: falsch ? 'mittel' : 'leicht', ganz: true,
  };
};
S['E-ZZ-ZAHNSTAFFEL'] = (ctx) => {
  const ps = zzPositionen();
  const jahr = pick([1, 2, 3]);
  const grenze = { 1: pick([500, 750, 1000]), 2: pick([1000, 1500]), 3: pick([2000, 2500]) }[jahr];
  const bisher = r2(grenze * pick([0.4, 0.6, 0.8, 0.9]));
  const tarifleistung = r2(summe(ps) * 0.9);
  const zahl = r2(Math.min(tarifleistung, grenze - bisher));
  const kz = r2(summe(ps) - zahl);
  const A = [
    () => `Ihr Tarif sieht im ${jahr}. Versicherungsjahr eine Höchstleistung von ${eur(grenze)} vor. Davon wurden bereits ${eur(bisher)} ausgezahlt. Wir erstatten daher ${eur(zahl)}.`,
    () => `Die Höchstleistung für die ersten Vertragsjahre ist nach Auszahlung von ${eur(zahl)} ausgeschöpft (Zahnstaffel ${jahr}. Jahr: ${eur(grenze)}).`,
  ];
  return {
    eids: ['E-ZZ-ZAHNSTAFFEL'], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: 'Die Zahnstaffel begrenzt die Leistung in den ersten Vertragsjahren tariflich; keine gebührenrechtliche Stellungnahme, den Patienten informieren.',
    kurz: 'Zahnstaffel (Patient informieren)', belege: [...belegeVon('E-ZZ-ZAHNSTAFFEL'), 'T-PATIENT-WARUM-ZUSATZ'], kontext: 'Rechnung GOZ-konform; Erstattungsgrenze laut Tarif.', tags: ['zusatz', 'zahnstaffel'], schwer: 'leicht', ganz: true,
  };
};
S['E-ZZ-FEHLENDE-ZAEHNE'] = (ctx) => {
  const z = pick([36, 46, 35, 45, 26, 16]);
  const ps = [pos('GOZ 9010', 2.3, 1, { zahn: z }), sach('Material (§ 4 Abs. 3 GOZ)', int(280, 360), { bezeichnung: 'Implantat' }), pos('GOZ 9000', 2.3, 1)];
  const falsch = chance(0.35);
  const vb = plusTage(ctx.behandlung, -int(200, 600));
  const vbs = dstr(tag(vb.getUTCFullYear(), vb.getUTCMonth() + 1, 1));
  const A = [
    () => `Für bei Vertragsschluss fehlende und noch nicht ersetzte Zähne besteht kein Versicherungsschutz. Zahn ${z} fehlte nach unseren Unterlagen bereits bei Versicherungsbeginn am ${vbs}.`,
    () => `Im Antrag wurde Zahn ${z} als fehlend angegeben. Der Ersatz bei Vertragsbeginn fehlender Zähne ist nach den Tarifbedingungen ausgeschlossen.`,
  ];
  return {
    eids: ['E-ZZ-FEHLENDE-ZAEHNE'], positionen: ps, kuerzung: summe(ps), absatz: pick(A)(), empfehlung: falsch ? 'widersprechen' : 'patient_informieren',
    kern: falsch ? `Laut Kartei wurde Zahn ${z} erst nach Vertragsbeginn entfernt; der Patient sollte widersprechen, die Praxis bescheinigt nur das Extraktionsdatum.`
      : `Zahn ${z} fehlte bei Vertragsschluss; keine Stellungnahme, den Patienten informieren und auf Wunsch das Extraktionsdatum bescheinigen.`,
    kurz: `fehlender Zahn ${z} (${falsch ? 'Daten widerlegen' : 'Patient informieren'})`, belege: [...belegeVon('E-ZZ-FEHLENDE-ZAEHNE'), 'T-PATIENT-ZUSATZ-KARTEIDATEN'],
    kontext: falsch ? `Laut Kartei Extraktion von Zahn ${z} am ${dstr(plusTage(vb, int(30, 120)))}.` : `Laut Kartei Extraktion von Zahn ${z} am ${dstr(plusTage(vb, -int(200, 900)))}.`,
    tags: ['zusatz', 'fehlende_zaehne'], schwer: falsch ? 'mittel' : 'leicht', ganz: true,
  };
};
S['E-ZZ-ANZEIGEPFLICHT'] = (ctx) => {
  const ps = zzPositionen();
  const A = [
    () => `Bei Antragstellung wurde die Frage nach angeratenen oder laufenden Zahnbehandlungen verneint. Nach den eingereichten Unterlagen war jedoch bereits eine Behandlung angeraten. Wir treten daher vom Vertrag zurück (§ 19 VVG).`,
    () => `Die Gesundheitsfragen im Antrag wurden unzutreffend beantwortet. Wegen Verletzung der vorvertraglichen Anzeigepflicht (§ 19 Abs. 2 VVG) erklären wir den Rücktritt; Leistungen erbringen wir nicht.`,
  ];
  return {
    eids: ['E-ZZ-ANZEIGEPFLICHT'], positionen: ps, kuerzung: summe(ps), absatz: pick(A)(), empfehlung: 'patient_informieren',
    kern: 'Rücktritt wegen Anzeigepflichtverletzung ist eine reine Vertragsfrage zwischen Patient und Versicherer; keine Stellungnahme der Praxis, den Patienten informieren, dass die Rechnung geschuldet bleibt.',
    kurz: 'Anzeigepflicht/Rücktritt (Patient informieren)', belege: [...belegeVon('E-ZZ-ANZEIGEPFLICHT'), 'F-VVG-19-RUECKTRITT', 'T-PATIENT-ZAHLUNGSPFLICHT'],
    kontext: 'Die Praxis kennt die Antragsfragen nicht.', tags: ['zusatz', 'anzeigepflicht'], schwer: 'mittel', ganz: true,
  };
};

// ---------------------------------------------------------------- Verteilung
const GEWICHTE = {
  PKV: {
    'E-FAKTOR-BEGRUENDUNG': 40, 'E-FAKTOR-PAUSCHAL': 12, 'E-FAKTOR-KUERZUNG-UNTER-2-3': 10, 'E-FAKTORGRUND-IN-LEISTUNGSBESCHREIBUNG': 10,
    'E-WIRTSCHAFTLICHE-AUFKLAERUNG': 5, 'E-VEREINBARUNG-2-GOZ': 5, 'E-VEREINBARUNG-FORM': 5, 'E-VERLANGENSLEISTUNG': 5, 'E-ANALOG-ABGELEHNT': 32,
    'E-ANALOG-GEBUEHR-HERABGESTUFT': 11, 'E-ZIELLEISTUNG': 24, 'E-2197-NEBEN-FUELLUNG': 24, 'E-ABSCHNITTSFREMD': 5, 'E-HAEUFIGKEIT': 14,
    'E-PAR-PFLICHTANGABE': 8, 'E-GOAE-POSITION': 10, 'E-HYGIENEPAUSCHALE': 3, 'E-RECHNUNG-FORMAL': 5, 'E-LABOR-UEBERHOEHT': 20,
    'E-LABOR-SACHKOSTENLISTE': 6, 'E-MATERIAL-PRAXISKOSTEN': 14, 'E-MED-NOTWENDIGKEIT': 18, 'E-IMPLANTAT-STATT-BRUECKE': 8, 'E-IMPLANTAT-ANZAHL': 5,
    'E-UEBERMASS-KOSTEN': 6, 'E-METHODE-NICHT-ANERKANNT': 3, 'E-UNTERLAGEN-GUTACHTEN': 5, 'E-TEILKUERZUNG-ZURUECKBEHALTEN': 4, 'E-TARIF-AUSSCHLUSS': 6,
    'E-HKP-GEBUEHR': 3, 'E-ZZ-ANZEIGEPFLICHT': 3,
  },
  Beihilfe: {
    'E-BH-SCHWELLENWERT': 22, 'E-FAKTOR-PAUSCHAL': 4, 'E-FAKTOR-KUERZUNG-UNTER-2-3': 3, 'E-FAKTORGRUND-IN-LEISTUNGSBESCHREIBUNG': 3,
    'E-VEREINBARUNG-2-GOZ': 3, 'E-VEREINBARUNG-FORM': 2, 'E-VERLANGENSLEISTUNG': 2, 'E-ANALOG-ABGELEHNT': 8, 'E-ANALOG-GEBUEHR-HERABGESTUFT': 3,
    'E-ZIELLEISTUNG': 6, 'E-2197-NEBEN-FUELLUNG': 6, 'E-ABSCHNITTSFREMD': 1, 'E-HAEUFIGKEIT': 4, 'E-PAR-PFLICHTANGABE': 2, 'E-GOAE-POSITION': 3,
    'E-HYGIENEPAUSCHALE': 2, 'E-RECHNUNG-FORMAL': 2, 'E-MATERIAL-PRAXISKOSTEN': 4, 'E-MED-NOTWENDIGKEIT': 4, 'E-METHODE-NICHT-ANERKANNT': 2,
    'E-UNTERLAGEN-GUTACHTEN': 2, 'E-BH-MATERIAL-LABOR': 22, 'E-BH-IMPLANTAT': 17, 'E-BH-FUNKTIONSANALYSE': 7, 'E-BH-KFO-ERWACHSENE': 5, 'E-BH-ANWAERTER': 4,
  },
  Zusatz: {
    'E-FAKTOR-BEGRUENDUNG': 6, 'E-VEREINBARUNG-2-GOZ': 2, 'E-VEREINBARUNG-FORM': 1, 'E-VERLANGENSLEISTUNG': 2, 'E-WIRTSCHAFTLICHE-AUFKLAERUNG': 3,
    'E-RECHNUNG-FORMAL': 2, 'E-LABOR-UEBERHOEHT': 5, 'E-LABOR-SACHKOSTENLISTE': 4, 'E-MED-NOTWENDIGKEIT': 6, 'E-IMPLANTAT-STATT-BRUECKE': 3,
    'E-IMPLANTAT-ANZAHL': 2, 'E-UEBERMASS-KOSTEN': 2, 'E-UNTERLAGEN-GUTACHTEN': 2, 'E-TEILKUERZUNG-ZURUECKBEHALTEN': 2, 'E-TARIF-AUSSCHLUSS': 4,
    'E-HKP-GEBUEHR': 3, 'E-ZZ-WARTEZEIT': 15, 'E-ZZ-ANGERATEN': 12, 'E-ZZ-ZAHNSTAFFEL': 12, 'E-ZZ-FEHLENDE-ZAEHNE': 8, 'E-ZZ-ANZEIGEPFLICHT': 4,
  },
};
// Länder je Beihilfe-Einwand (nur Länder, deren Regel in beihilfe.jsonl belegt ist)
const LAENDER = {
  'E-BH-FUNKTIONSANALYSE': ['Bund'], 'E-BH-ANWAERTER': ['Bund'], 'E-BH-KFO-ERWACHSENE': ['Bund', 'BW'],
  'E-VEREINBARUNG-2-GOZ': ['Bund', 'Bayern', 'BW'], 'E-VERLANGENSLEISTUNG': ['Bund', 'Bayern', 'BW'],
};
const LANDGEWICHT = { Bund: 22, NRW: 27, Bayern: 22, BW: 32 };
const NUR2026 = (eid, land) => (eid === 'E-BH-MATERIAL-LABOR' || eid === 'E-BH-IMPLANTAT') && (land === 'Bund' || land === 'BW');

function verteile(gew, n) { // Largest-Remainder
  const ks = Object.keys(gew); const s = ks.reduce((a, k) => a + gew[k], 0);
  const roh = ks.map((k) => ({ k, x: (gew[k] * n) / s }));
  const out = {}; let rest = n;
  for (const r of roh) { out[r.k] = Math.floor(r.x); rest -= out[r.k]; }
  roh.sort((a, b) => (b.x - Math.floor(b.x)) - (a.x - Math.floor(a.x)));
  for (let i = 0; i < rest; i++) out[roh[i].k]++;
  return out;
}

// ---------------------------------------------------------------- Briefteile
const ABSENDER = {
  PKV: ['Muster-Krankenversicherung AG', 'Beispiel Private Krankenversicherung a. G.', 'Exempla Krankenversicherung AG', 'Fiktiva Kranken AG', 'Modellia Private Krankenversicherung AG', 'Probanda Versicherungsverein a. G.', 'Musterhafen Krankenversicherung AG', 'Platzhalter Krankenversicherung AG', 'Nordmuster Kranken AG', 'Beispielstadt Private Krankenversicherung'],
  Zusatz: ['Exempla Zahnzusatz', 'Muster-Zahnschutz AG', 'Beispiel Dental Plus Versicherung', 'Fiktiva Zahn-Tarife AG', 'Modellia Zahnzusatz a. G.', 'Probadent Zusatzversicherung'],
  Beihilfe: {
    Bund: ['Beispiel-Beihilfestelle (Bund)', 'Muster-Beihilfeservice Bund', 'Exempla-Festsetzungsstelle für Bundesbedienstete'],
    NRW: ['Muster-Beihilfestelle Nordrhein-Westfalen', 'Beispiel-Beihilfestelle NRW', 'Exempla-Beihilfeamt West'],
    Bayern: ['Beispiel-Festsetzungsstelle Bayern', 'Muster-Beihilfestelle Süd', 'Exempla-Beihilfeservice Bayern'],
    BW: ['Beispiel-Beihilfestelle Baden-Württemberg', 'Muster-Beihilfeservice Südwest', 'Exempla-Beihilfestelle BW'],
  },
};
const TARIFNAME = { PKV: ['Tarif KomfortZahn', 'Tarif Z90', 'Tarif PrivatPlus', 'Tarif Basis-Z', 'Tarif ZahnTop', 'Tarif Kompakt 100'], Zusatz: ['Tarif ZahnPlus 90', 'Tarif DentPremium', 'Tarif Zahn80', 'Tarif SmileExtra', 'Tarif ZE-Komfort'] };

function anrede(ctx) {
  if (ctx.adressat === 'praxis') return pick(['Sehr geehrte Damen und Herren,', 'Sehr geehrte Frau Dr. [Name], sehr geehrter Herr Dr. [Name],', 'Sehr geehrtes Praxisteam,', 'Sehr geehrte Damen und Herren,']);
  return pick(['Sehr geehrte Frau [Name],', 'Sehr geehrter Herr [Name],', 'Sehr geehrte Damen und Herren,', 'Sehr geehrte versicherte Person,', 'Guten Tag [Name],']);
}
function kopf(ctx) {
  const L = [];
  L.push(ctx.absender);
  L.push(pick(['Datum: ', '', 'Datum: ']) + ctx.datumS);
  const vg = pick(['Vorgangsnummer', 'Unser Zeichen', 'Leistungsnummer', 'Belegnummer', 'Vorgang']);
  L.push(`${vg}: ${ctx.kt === 'Beihilfe' ? pick(['BH', 'BF', 'B']) : pick(['VN', 'LA', 'ZB', 'K', 'LP'])}-${ctx.jahr}-${String(int(10000, 99999))}`);
  if (ctx.kt === 'Beihilfe') L.push(pick(['Beihilfebescheid', 'Bescheid über die Gewährung von Beihilfe', 'Beihilfefestsetzung']) + ` – ${pick(['Personalnummer', 'Beihilfenummer'])}: [Nummer]`);
  else L.push(`${pick(['Versicherungsnummer', 'Vertragsnummer', 'Versicherungsschein-Nr.'])}: [Nummer]${ctx.tarif ? `, ${ctx.tarif}` : ''}`);
  if (ctx.adressat === 'praxis') L.push(pick(['Patient: [Name]', 'Versicherte Person: [Name]', 'Ihr Patient: [Name], geb. [Datum]']));
  const bez = pick([
    `Bezug: Rechnung vom ${ctx.rechnungS} über ${eur(ctx.summe)}`,
    `Betreff: Zahnarztrechnung vom ${ctx.rechnungS} (${eur(ctx.summe)}), Behandlung ${ctx.zeitraumS}`,
    `Ihr Antrag vom ${ctx.antragS} – Zahnarztrechnung vom ${ctx.rechnungS}, Rechnungsbetrag ${eur(ctx.summe)}`,
    `Leistungsabrechnung zur zahnärztlichen Rechnung vom ${ctx.rechnungS} über ${eur(ctx.summe)}`,
    `Bezug: Ihre Einreichung vom ${ctx.antragS}, zahnärztliche Liquidation vom ${ctx.rechnungS} (${eur(ctx.summe)})`,
  ]);
  L.push(bez);
  return L.join('\n');
}
function einleitung(ctx) {
  const bh = ctx.kt === 'Beihilfe';
  if (ctx.adressat === 'praxis') return pick([
    'Ihr Patient hat uns Ihre Rechnung zur Erstattung vorgelegt. Nach Prüfung teilen wir Ihnen Folgendes mit.',
    'wir haben die von Ihnen erstellte Rechnung geprüft, die uns im Rahmen der Abtretung vorliegt.',
    'zu der uns übersandten Liquidation nehmen wir wie folgt Stellung.',
    'die versicherte Person hat uns gebeten, Ihnen das Ergebnis unserer Rechnungsprüfung mitzuteilen.',
  ]);
  if (bh) return pick([
    'auf Ihren Antrag wird Ihnen Beihilfe wie folgt gewährt.',
    'über Ihren Beihilfeantrag haben wir wie folgt entschieden.',
    'zu den eingereichten Aufwendungen ergeht folgende Festsetzung.',
    'wir haben Ihren Antrag auf Beihilfe bearbeitet. Nicht alle Aufwendungen konnten in voller Höhe berücksichtigt werden.',
    'die Prüfung der eingereichten zahnärztlichen Rechnung ist abgeschlossen.',
  ]);
  return pick([
    'vielen Dank für die Einreichung der zahnärztlichen Rechnung. Wir haben sie sorgfältig geprüft.',
    'wir haben die eingereichte Rechnung geprüft und können sie leider nicht in voller Höhe erstatten.',
    'gern haben wir die Rechnung Ihrer Zahnarztpraxis für Sie geprüft.',
    'zu Ihrer Einreichung teilen wir Ihnen das Ergebnis unserer Leistungsprüfung mit.',
    'Ihre Rechnung haben wir erhalten und nach den vereinbarten Tarifbedingungen bearbeitet.',
    'wir danken Ihnen für die Unterlagen. Bei der Prüfung haben sich Abweichungen ergeben, die wir Ihnen nachfolgend erläutern.',
  ]);
}
function posZeile(p, stil) {
  const z = p.zahn ? `Zahn ${p.zahn}` : '';
  const anz = p.anzahl > 1 ? `${p.anzahl}x` : '1x';
  if (p.faktor === null) return stil === 0 ? `- ${p.nr}${p.bezeichnung ? ` (${p.bezeichnung})` : ''}: ${eur(p.betrag)}` : `${p.nr}: ${eur(p.betrag)}`;
  if (stil === 0) return `- ${p.nr}${z ? `, ${z}` : ''}, ${anz}, Faktor ${fk(p.faktor)}: ${eur(p.betrag)}`;
  if (stil === 1) return `${p.nr} | ${z || '–'} | ${anz} | ${fk(p.faktor)} | ${eur(p.betrag)}`;
  return `${p.nr} (${anz}, ${fk(p.faktor)}-fach${z ? `, ${z}` : ''}) ${eur(p.betrag)}`;
}
function tabelle(ps) {
  const stil = int(0, 2);
  const kopfz = pick(['Berechnete Positionen:', 'Eingereichte Leistungen:', 'Rechnungspositionen (Auszug der geprüften Positionen):', 'Übersicht der Rechnung:']);
  const kz = stil === 1 ? '\nNr. | Zahn | Anzahl | Faktor | Betrag' : '';
  return kopfz + kz + '\n' + ps.map((p) => posZeile(p, stil)).join('\n');
}
function betragsblock(ctx) {
  const { summe: s, kuerzung: k } = ctx;
  const ef = r2(s - k);
  if (ctx.kt === 'Beihilfe') {
    const bs = ctx.bemessung;
    const bei = r2((ef * bs) / 100);
    return pick([
      `Rechnungsbetrag: ${eur(s)}\nDavon nicht beihilfefähig: ${eur(k)}\nBeihilfefähig: ${eur(ef)}\nBemessungssatz: ${bs} %\nBeihilfe: ${eur(bei)}`,
      `Von den geltend gemachten Aufwendungen in Höhe von ${eur(s)} sind ${eur(ef)} beihilfefähig; ${eur(k)} konnten nicht berücksichtigt werden. Bei einem Bemessungssatz von ${bs} % ergibt sich eine Beihilfe von ${eur(bei)}.`,
      `Beantragt: ${eur(s)} | nicht beihilfefähig: ${eur(k)} | beihilfefähig: ${eur(ef)} | Beihilfe (${bs} %): ${eur(bei)}`,
    ]);
  }
  return pick([
    `Rechnungsbetrag: ${eur(s)}\nNicht erstattungsfähig: ${eur(k)}\nErstattungsfähig: ${eur(ef)}`,
    `Von dem Rechnungsbetrag in Höhe von ${eur(s)} erkennen wir ${eur(ef)} als erstattungsfähig an. Der Differenzbetrag von ${eur(k)} kann nicht erstattet werden.`,
    `Eingereicht: ${eur(s)}; Kürzung: ${eur(k)}; berücksichtigt: ${eur(ef)}.`,
    ef > 0 ? `Insgesamt ergibt sich eine Kürzung um ${eur(k)}. Den verbleibenden Betrag von ${eur(ef)} überweisen wir ${ctx.adressat === 'praxis' ? 'an die angegebene Bankverbindung' : 'in den nächsten Tagen auf Ihr Konto'}.` : `Der Rechnungsbetrag von ${eur(s)} ist in voller Höhe (${eur(k)}) nicht erstattungsfähig.`,
  ]);
}
function schluss(ctx) {
  const bh = ctx.kt === 'Beihilfe';
  const t = [];
  if (!bh) t.push(pick([
    'Für Rückfragen stehen wir Ihnen gern zur Verfügung.',
    'Bei Fragen erreichen Sie uns unter der bekannten Servicenummer.',
    'Sollte Ihre Zahnarztpraxis weitere Informationen haben, prüfen wir den Vorgang gern erneut.',
    'Wir empfehlen Ihnen, den Differenzbetrag mit Ihrer Zahnarztpraxis zu besprechen.',
    'Eine ergänzende Stellungnahme der behandelnden Praxis berücksichtigen wir gern.',
    'Wir bitten um Ihr Verständnis.',
  ]));
  else t.push(ctx.summe - ctx.kuerzung > 0.004 ? pick(['Die Beihilfe wird auf das bekannte Konto überwiesen.', 'Der Betrag wird in den nächsten Tagen angewiesen.', 'Die Auszahlung erfolgt auf das hinterlegte Konto.']) : pick(['Eine Auszahlung erfolgt nicht.', 'Eine Beihilfe kann für diese Aufwendungen nicht gewährt werden.']));
  if (bh) t.push(pick([
    'Rechtsbehelfsbelehrung: Gegen diesen Bescheid kann innerhalb eines Monats nach Bekanntgabe Widerspruch erhoben werden. Der Widerspruch ist schriftlich bei der oben genannten Stelle einzulegen.',
    'Rechtsbehelfsbelehrung: Gegen diesen Bescheid können Sie innerhalb eines Monats nach seiner Bekanntgabe schriftlich Widerspruch bei der Stelle einlegen, die den Bescheid erlassen hat.',
    'Rechtsbehelfsbelehrung: Dieser Bescheid kann innerhalb eines Monats nach Bekanntgabe mit dem Widerspruch angefochten werden. Der Widerspruch ist bei der Festsetzungsstelle schriftlich einzureichen.',
    'Hinweis zum Rechtsbehelf: Gegen diese Festsetzung ist binnen eines Monats nach Bekanntgabe der Widerspruch zulässig. Er ist schriftlich oder zur Niederschrift bei der bescheiderlassenden Stelle einzulegen.',
  ]));
  t.push(pick(['Mit freundlichen Grüßen', 'Freundliche Grüße', 'Mit freundlichem Gruß']) + '\n' + (bh ? pick(['Ihre Beihilfestelle', 'Die Festsetzungsstelle', 'Im Auftrag\n[Sachbearbeitung]']) : pick(['Ihre Leistungsabteilung', 'Leistungsservice Zahn', 'Ihr Kundenservice', '[Sachbearbeitung]\nLeistungsprüfung'])));
  return t.join('\n\n');
}
const VERBINDER = ['', 'Ferner: ', 'Zu einer weiteren Position: ', 'Weiterhin gilt: ', 'Außerdem: ', 'Darüber hinaus: ', 'Zudem: '];

function woerter(s) { return s.split(/\s+/).filter(Boolean).length; }

// ---------------------------------------------------------------- Vage Schreiben
function vageFall(ctx) {
  const ps = shuffle([() => pos('GOZ 0010', 2.3), () => pos('GOZ 2100', 2.3, 1, { zahn: pick(SZ) }), () => pos('GOZ 2410', 3.0, 3, { zahn: pick(MOLAR) }), () => pos('GOZ 2197', 2.3, 1), () => pos('GOZ 0090', 2.3, 2), () => pos('GOÄ 5000', 1.8, 2), () => pos('GOZ 2210', 2.3, 1, { zahn: pick(ALLZ) })]).slice(0, int(3, 4)).map((f) => f());
  const s = summe(ps);
  const kz = r2(s * pick([0.08, 0.12, 0.17, 0.23, 0.3]));
  const nrs = ps.map((p) => p.nr.replace(/^(GOZ|GOÄ) /, '$1 ')).join(', ');
  const A = [
    () => `Die Rechnung (${nrs}) wurde nach den tariflichen Bestimmungen geprüft. Einzelne Leistungen sind nicht erstattungsfähig. Ein Teilbetrag von ${eur(kz)} konnte daher nicht berücksichtigt werden.`,
    () => `Bei der Prüfung der Positionen ${nrs} haben sich Abweichungen ergeben. Wir haben die Erstattung um ${eur(kz)} gemindert.`,
    () => `Teilweise nicht ${ctx.kt === 'Beihilfe' ? 'beihilfefähig' : 'erstattungsfähig'} (${eur(kz)}). Erläuterung: siehe Hinweisschlüssel ${int(11, 89)}. Geprüft wurden ${nrs}.`,
    () => `Wir bitten um Einreichung weiterer Unterlagen zur Rechnung (${nrs}). Bis dahin bleibt ein Betrag von ${eur(kz)} unberücksichtigt.`,
    () => `Die zahnärztliche Rechnung mit den Positionen ${nrs} entspricht nicht in allen Punkten den Bestimmungen. Der nicht anerkannte Betrag beläuft sich auf ${eur(kz)}.`,
    () => `Nach Prüfung ergibt sich zu den Positionen ${nrs} eine Differenz von ${eur(kz)}, die wir nicht übernehmen. Für Einzelheiten wenden Sie sich bitte an Ihre Zahnarztpraxis.`,
  ];
  return {
    eids: [], positionen: ps, kuerzung: kz, absatz: pick(A)(), empfehlung: 'rueckfrage',
    kern: 'Das Schreiben nennt weder die gekürzten Positionen noch einen nachprüfbaren Grund; vor jeder Stellungnahme muss beim Kostenträger schriftlich nachgefragt werden, welche Position aus welchem Grund gekürzt wurde.',
    kurz: 'unklar (Rückfrage)', belege: ctx.kt === 'Beihilfe' ? ['F-BH-WIDERSPRUCH', 'T-HINWEIS-RDG'] : ['F-PKV-202', 'R-VVG-202', 'T-PATIENT-ANFRAGE-202', 'T-HINWEIS-RDG'],
    kontext: 'Die Rechnung ist aus Sicht der Praxis vollständig und begründet.', tags: ['unklar'], schwer: 'mittel',
  };
}

// ---------------------------------------------------------------- Belege nach Kostenträger/Land filtern
const LANDNORM = { Bund: ['R-BBHV-', 'BH-BUND-'], NRW: ['R-BVONRW-', 'BH-NRW-'], Bayern: ['R-BAYBHV-', 'BH-BY-'], BW: ['R-BVOBW-', 'BH-BW-'] };
const NUR_PKV = ['R-VVG-', 'R-MBKK-', 'F-PKV-', 'T-PATIENT-WARUM-PKV', 'T-PATIENT-WARUM-ZUSATZ', 'T-PATIENT-ANFRAGE-', 'T-PATIENT-NAECHSTE-SCHRITTE', 'T-PATIENT-ZUSATZ-', 'T-EINLEITUNG-PKV', 'F-ZZ-', 'F-VVG-'];
const NUR_BH = ['R-BBHV-', 'R-BVONRW-', 'R-BAYBHV-', 'R-BVOBW-', 'BH-', 'F-BH-', 'T-PATIENT-WARUM-BEIHILFE', 'T-EINLEITUNG-BEIHILFE'];
function passend(ids, ctx) {
  return ids.filter((id) => {
    if (ctx.kt === 'Beihilfe') {
      if (NUR_PKV.some((p) => id.startsWith(p))) return false;
      if (id === 'BH-BUND-INNENVERHAELTNIS') return true;
      for (const [l, pre] of Object.entries(LANDNORM)) if (l !== ctx.land && pre.some((p) => id.startsWith(p))) return false;
      return true;
    }
    return !NUR_BH.some((p) => id.startsWith(p));
  });
}

// ---------------------------------------------------------------- Fall bauen
const PRIO = ['widersprechen', 'pruefen', 'korrigieren', 'patient_informieren', 'rueckfrage'];
const RECHT_EMPF = new Set(['korrigieren', 'patient_informieren']);

function baueFall(slot, nummer) {
  const kt = slot.kt;
  const ctx = { kt };
  ctx.land = slot.land || null;
  ctx.adressat = kt === 'PKV' ? (chance(0.25) ? 'praxis' : 'patient') : kt === 'Zusatz' ? (chance(0.1) ? 'praxis' : 'patient') : 'patient';
  ctx.absender = kt === 'Beihilfe' ? pick(ABSENDER.Beihilfe[ctx.land]) : pick(ABSENDER[kt]);
  ctx.tarif = kt === 'Beihilfe' ? null : chance(0.6) ? pick(TARIFNAME[kt]) : null;
  ctx.bemessung = pick([50, 50, 70, 80]);
  // Daten
  const nur26 = slot.eids.some((e) => NUR2026(e, ctx.land));
  const von = nur26 ? tag(2026, 3, 2) : tag(2025, 3, 20);
  const datum = zwischen(von, tag(2026, 11, 25));
  const antrag = plusTage(datum, -int(7, 30));
  const rechnung = plusTage(antrag, -int(3, 30));
  let behandlung = plusTage(rechnung, -int(5, 60));
  if (nur26 && behandlung < tag(2026, 1, 5)) behandlung = tag(2026, 1, int(5, 20));
  const behBis = plusTage(behandlung, int(0, 21));
  Object.assign(ctx, { datum, behandlung, jahr: behandlung.getUTCFullYear(), datumS: dstr(datum), antragS: dstr(antrag), rechnungS: dstr(rechnung), zeitraumS: behBis.getTime() === behandlung.getTime() ? `am ${dstr(behandlung)}` : `vom ${dstr(behandlung)} bis ${dstr(behBis)}` });

  WAEHRUNG = chance(0.75) ? '€' : 'EUR';
  const teile = slot.vage ? [vageFall(ctx)] : slot.eids.map((e) => S[e](ctx));
  const positionen = teile.flatMap((t) => t.positionen);
  // kleine Rechnungen um unstrittige Standardpositionen ergänzen (realistischer Rechnungsumfang)
  // Schwelle mit den alten Arbeitswerten (p.alt), damit die Zufallsfolge und damit alle Fälle gleich bleiben
  if (!slot.vage && r2(positionen.reduce((s, p) => s + p.alt, 0)) < 160) {
    const vorhanden = new Set(positionen.map((p) => p.nr));
    const fueller = shuffle([() => pos('GOZ 0010', 2.3), () => pos('GOÄ 5000', 1.8, int(1, 2)), () => pos('GOÄ 1', 2.3), () => pos('GOZ 1040', 2.3, int(20, 28)), () => pos('GOZ 4005', 2.3)])
      .map((f) => f()).filter((p) => !vorhanden.has(p.nr)).slice(0, int(1, 2));
    positionen.push(...fueller);
  }
  // Rechnungspositionen ohne Hilfsfelder zusammenstellen
  const rpos = positionen.map((p) => {
    const o = { nr: p.nr, faktor: p.faktor, anzahl: p.anzahl, betrag: p.betrag };
    if (p.zahn) o.zahn = p.zahn;
    if (p.bezeichnung) o.bezeichnung = p.bezeichnung;
    if (p.begruendung) o.begruendung = p.begruendung;
    return o;
  });
  ctx.summe = summe(rpos);
  ctx.kuerzung = r2(teile.reduce((s, t) => s + t.kuerzung, 0));

  // Brief bauen; bei Überlänge knapper
  let brief, versuch = 0;
  do {
    const teilAbs = teile.map((t, i) => (i === 0 ? '' : pick(VERBINDER.slice(1))) + t.absatz);
    const blocks = [kopf(ctx), anrede(ctx) + '\n\n' + einleitung(ctx)];
    blocks.push(tabelle(rpos));
    blocks.push(teilAbs.join('\n\n'));
    blocks.push(betragsblock(ctx));
    blocks.push(schluss(ctx));
    brief = blocks.join('\n\n');
    versuch++;
  } while ((woerter(brief) > 300 || woerter(brief) < 80) && versuch < 12);

  // Erwartung
  const empfs = teile.map((t) => t.empfehlung);
  const empfehlung = PRIO.find((e) => empfs.includes(e));
  const eids = [...new Set(teile.flatMap((t) => t.eids))];
  const belege = passend(sauber(teile.flatMap((t) => t.belege)), ctx);
  const kern = teile.length === 1 ? teile[0].kern : `Das Schreiben enthält ${teile.length} Kürzungen, die getrennt zu behandeln sind: ` + teile.map((t) => t.kurz).join('; ') + '.';
  const schwer = teile.length > 1 ? 'schwer' : teile[0].schwer;
  const rechtTeil = teile.map((t) => (t.eids.includes('E-TEILKUERZUNG-ZURUECKBEHALTEN') ? 'nein' : t.eids.includes('E-UNTERLAGEN-GUTACHTEN') ? 'offen' : RECHT_EMPF.has(t.empfehlung) ? 'ja' : t.empfehlung === 'widersprechen' ? 'nein' : 'offen'));
  const gemischt = teile.length > 1 && rechtTeil.includes('ja') && rechtTeil.some((r) => r !== 'ja');
  const kostentraegerRecht = rechtTeil.every((r) => r === 'ja') ? 'ja' : rechtTeil.includes('ja') ? 'teilweise' : rechtTeil.includes('nein') ? 'nein' : 'offen';
  const tags = [...new Set([...teile.flatMap((t) => t.tags), ...(teile.length > 1 ? ['mehrfach'] : []), ...(gemischt ? ['gemischt'] : []), ctx.adressat === 'praxis' ? 'an_praxis' : 'an_patient'])];

  const fall = {
    id: 'X-' + String(nummer).padStart(4, '0'),
    nachgestellt: true,
    kostentraeger: kt,
    ...(kt === 'Beihilfe' ? { land: ctx.land } : {}),
    absender: ctx.absender,
    adressat: ctx.adressat,
    datum: ctx.datum.toISOString().slice(0, 10),
    schreiben: brief,
    rechnung: { datum: rechnung.toISOString().slice(0, 10), positionen: rpos, summe: ctx.summe, kuerzung: ctx.kuerzung },
    praxis_kontext: teile.map((t) => t.kontext).join(' '),
    erwartung: {
      einwand_ids: eids,
      empfehlung,
      kostentraeger_hat_recht: kostentraegerRecht,
      belege_erlaubt: belege,
      kernaussage: kern,
      teile: teile.map((t, i) => ({ einwand_ids: t.eids, empfehlung: t.empfehlung, kostentraeger_hat_recht: rechtTeil[i], kuerzung: r2(t.kuerzung), kernaussage: t.kern })),
    },
    schwierigkeit: schwer,
    tags,
  };
  return fall;
}

// ---------------------------------------------------------------- Slots planen
function plane() {
  const quote = { PKV: 420, Beihilfe: 175, Zusatz: 105 };
  const vage = { PKV: 21, Beihilfe: 9, Zusatz: 5 };
  const mehr = { PKV: 44, Beihilfe: 20, Zusatz: 6 };
  const slots = [];
  for (const kt of Object.keys(quote)) {
    const einzeln = quote[kt] - vage[kt] - mehr[kt];
    const n = verteile(GEWICHTE[kt], einzeln);
    for (const [e, c] of Object.entries(n)) for (let i = 0; i < c; i++) slots.push({ kt, eids: [e] });
    for (let i = 0; i < vage[kt]; i++) slots.push({ kt, eids: [], vage: true });
    // Mehrfachschreiben: nur Einwände, die nicht den ganzen Anspruch betreffen
    const pool = Object.keys(GEWICHTE[kt]).filter((e) => !['E-MED-NOTWENDIGKEIT', 'E-IMPLANTAT-STATT-BRUECKE', 'E-METHODE-NICHT-ANERKANNT', 'E-UNTERLAGEN-GUTACHTEN', 'E-TEILKUERZUNG-ZURUECKBEHALTEN', 'E-BH-KFO-ERWACHSENE', 'E-BH-ANWAERTER', 'E-ZZ-WARTEZEIT', 'E-ZZ-ANGERATEN', 'E-ZZ-ZAHNSTAFFEL', 'E-ZZ-FEHLENDE-ZAEHNE', 'E-ZZ-ANZEIGEPFLICHT', 'E-TARIF-AUSSCHLUSS', 'E-IMPLANTAT-ANZAHL'].includes(e));
    const gew = Object.fromEntries(pool.map((e) => [e, GEWICHTE[kt][e]]));
    for (let i = 0; i < mehr[kt]; i++) {
      const k = chance(0.75) ? 2 : 3;
      const es = [];
      while (es.length < k) { const e = wpick(gew); if (!es.includes(e)) es.push(e); }
      slots.push({ kt, eids: es });
    }
  }
  // Länder für Beihilfe
  for (const s of slots) {
    if (s.kt !== 'Beihilfe') continue;
    let erlaubt = ['Bund', 'NRW', 'Bayern', 'BW'];
    for (const e of s.eids) if (LAENDER[e]) erlaubt = erlaubt.filter((l) => LAENDER[e].includes(l));
    if (!erlaubt.length) { s.eids = s.eids.filter((e) => !LAENDER[e] || LAENDER[e].includes('Bund')); erlaubt = ['Bund']; }
    s.land = wpick(Object.fromEntries(erlaubt.map((l) => [l, LANDGEWICHT[l]])));
  }
  return shuffle(slots);
}

// ---------------------------------------------------------------- Lauf
function aehnlich(a, b) { // Jaccard über Wort-4-Gramme
  let n = 0; for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
}
function schindeln(t) { const w = t.toLowerCase().replace(/[0-9.,€]+/g, '#').split(/\s+/); const s = new Set(); for (let i = 0; i + 4 <= w.length; i++) s.add(w.slice(i, i + 4).join(' ')); return s; }

const slots = plane();
const faelle = [];
const sch = [];
for (const slot of slots) {
  let f, sh, tries = 0;
  while (true) {
    f = baueFall(slot, faelle.length + 1);
    sh = schindeln(f.schreiben);
    const maxSim = sch.reduce((m, s) => Math.max(m, aehnlich(sh, s)), 0);
    tries++;
    if (maxSim < 0.8 || tries > 15) break;
  }
  sch.push(sh);
  faelle.push(f);
}
if (faelle.length !== ANZAHL) throw new Error('Anzahl stimmt nicht: ' + faelle.length);
fs.writeFileSync(path.join(DIR, 'faelle.jsonl'), faelle.map((f) => JSON.stringify(f)).join('\n') + '\n', 'utf8');

// Kurzstatistik
const zaehl = (fn) => faelle.reduce((m, f) => { for (const k of [].concat(fn(f))) m[k] = (m[k] || 0) + 1; return m; }, {});
console.log('Fälle:', faelle.length);
console.log('Kostenträger:', zaehl((f) => f.kostentraeger));
console.log('Land:', zaehl((f) => f.land || '-'));
console.log('Empfehlung:', zaehl((f) => f.erwartung.empfehlung));
console.log('Kostenträger hat recht:', zaehl((f) => f.erwartung.kostentraeger_hat_recht));
console.log('Schwierigkeit:', zaehl((f) => f.schwierigkeit));
