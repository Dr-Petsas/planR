#!/usr/bin/env node
// Prüft faelle.jsonl gegen die Wissensbasis (../wissen) und gegen Plausibilitätsregeln.
// Aufruf: node pruefen.mjs   -> Exitcode 0 = alles in Ordnung, 1 = Fehler

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const WISSEN = path.join(DIR, '..', 'wissen');
const fehler = [];
const warn = [];
const F = (id, msg) => fehler.push(`${id}: ${msg}`);

// ---------------------------------------------------------------- Wissensbasis laden
const W = {};
for (const f of fs.readdirSync(WISSEN).filter((f) => f.endsWith('.jsonl'))) {
  for (const l of fs.readFileSync(path.join(WISSEN, f), 'utf8').split(/\r?\n/).filter(Boolean)) {
    const o = JSON.parse(l); W[o.id] = o;
  }
}
const EINWAENDE = Object.keys(W).filter((id) => id.startsWith('E-'));
const RECHT_IDS = Object.keys(W).filter((id) => id.startsWith('R-'));

// ---------------------------------------------------------------- Echte Namen (Sperrliste)
// Große deutsche PKV- und Zahnzusatzversicherer sowie Beihilfe-/Versorgungsbehörden.
const SPERR_I = [ // Groß-/Kleinschreibung egal, als ganzes Wort
  'Allianz', 'AXA', 'Barmenia', 'Continentale', 'Debeka', 'DEVK', 'DKV', 'ERGO', 'Generali', 'Gothaer', 'Hallesche', 'HanseMerkur',
  'HUK-Coburg', 'HUK', 'Landeskrankenhilfe', 'LVM', 'Mecklenburgische', 'Münchener Verein', 'Nürnberger', 'ottonova', 'Provinzial',
  'R\\+V', 'Signal Iduna', 'Iduna', 'Süddeutsche Krankenversicherung', 'Union Krankenversicherung', 'Universa', 'Württembergische',
  'Alte Oldenburger', 'Concordia', 'ARAG', 'Envivas', 'Janitos', 'Dentolo', 'Zurich', 'Getsafe', 'Würzburger', 'Die Bayerische',
  'Bayerische Beamtenkrankenkasse', 'Postbeamtenkrankenkasse', 'Krankenversorgung der Bundesbahnbeamten', 'Familienfürsorge',
  'Mannheimer', 'Rhion', 'Cosmos', 'Pax-Familienfürsorge', 'Huk24', 'VHV',
  'Bundesverwaltungsamt', 'Landesamt für Besoldung und Versorgung', 'Landesamt für Finanzen', 'Bezirksregierung',
  'Generalzolldirektion', 'Bundeseisenbahnvermögen', 'Bundesamt für das Personalmanagement', 'Kommunaler Versorgungsverband',
  'Rheinische Versorgungskassen', 'Westfälisch-Lippische Versorgungskasse', 'Versorgungskasse', 'Oberfinanzdirektion',
  'Zentrale Besoldungs- und Versorgungsstelle', 'Familienkasse', 'Deutsche Rentenversicherung', 'Bundesagentur für Arbeit',
];
const SPERR_CS = ['SDK', 'UKV', 'LKH', 'BBKK', 'PBeaKK', 'KVB', 'BVA', 'LBV', 'LfF', 'ZBV', 'KVBW', 'VGH', 'Inter', 'IDEAL', 'Ideal', 'Signal', 'Pax'];
const sperrRe = [
  ...SPERR_I.map((n) => new RegExp(`(^|[^\\p{L}])${n}($|[^\\p{L}])`, 'iu')),
  ...SPERR_CS.map((n) => new RegExp(`(^|[^\\p{L}])${n}($|[^\\p{L}])`, 'u')),
];

// ---------------------------------------------------------------- Hilfen
const r2 = (x) => Math.round(x * 100 + Number.EPSILON) / 100;
const eurFest = (x) => { const [g, d] = r2(x).toFixed(2).split('.'); return g.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d; };
const woerter = (s) => s.split(/\s+/).filter(Boolean).length;
const NORM = { GOZ: 'GOZ', 'GOÄ': 'GOAE', VVG: 'VVG', BBhV: 'BBHV', BayBhV: 'BAYBHV', 'BVO NRW': 'BVONRW', 'BVO BW': 'BVOBW', 'MB/KK': 'MBKK', BGB: 'BGB' };
const PARA_RE = /§\s*(\d+[a-z]?)(?:\s*Abs\.\s*(\d+))?(?:\s*Satz\s*\d+)?(?:\s*(?:Nr\.|Buchst\.)\s*[\w]+)?\s+(GOZ|GOÄ|VVG|BBhV|BayBhV|BVO NRW|BVO BW|MB\/KK|BGB)/g;
function paragraphGibtEs(par, abs, norm) {
  const basis = `R-${NORM[norm]}-${par}`;
  if (abs) return RECHT_IDS.some((id) => id === `${basis}-${abs}` || id.startsWith(`${basis}-${abs}-`) || (id === basis));
  return RECHT_IDS.some((id) => id === basis || id.startsWith(basis + '-'));
}
const quad = (z) => Math.floor(z / 10);

// ---------------------------------------------------------------- Amtliche Gebühren (gebuehren.jsonl)
// Gebühr je Leistung = Punktzahl × Punktwert × Faktor, einmal kaufmännisch auf Cent gerundet; × Anzahl.
const GEB = {};
for (const o of Object.values(W)) if (o.art === 'gebuehr') GEB[`${o.verzeichnis} ${o.nummer}`] = o;
function gebuehrCent(punktzahl, punktwertCent, faktor) {
  const n = BigInt(punktzahl) * BigInt(Math.round(punktwertCent * 100000)) * BigInt(Math.round(faktor * 100));
  let q = n / 10000000n; if (2n * (n % 10000000n) >= 10000000n) q += 1n;
  return Number(q);
}
function hoechstsatz(g) {
  if (g.verzeichnis === 'GOZ') return 3.5;
  const m = /bis (?:höchstens )?(\d+),(\d+)-fach/.exec(g.gebuehrenrahmen || '');
  return m ? Number(`${m[1]}.${m[2]}`) : null;
}
const PUNKTWERT = { GOZ: 5.62421, 'GOÄ': 5.82873 };
for (const g of Object.values(GEB)) { // Selbsttest der Rechenregel gegen die Beträge der Wissensbasis
  if (g.punktzahl == null) continue;
  if (g.punktwert_cent !== PUNKTWERT[g.verzeichnis]) warn.push(`${g.id}: Punktwert ${g.punktwert_cent} weicht vom erwarteten ${PUNKTWERT[g.verzeichnis]} ab`);
  for (const [feld, f] of [['betrag_1_0', 1], ['betrag_1_8', 1.8], ['betrag_2_3', 2.3], ['betrag_2_5', 2.5], ['betrag_3_5', 3.5]]) {
    if (typeof g[feld] === 'number' && gebuehrCent(g.punktzahl, g.punktwert_cent, f) !== Math.round(g[feld] * 100)) warn.push(`${g.id}: ${feld} ${g[feld]} passt nicht zur Rechenregel`);
  }
}
let maxBetragAbw = 0, positionenGeprueft = 0;
const LANDPRE = { Bund: ['R-BBHV-', 'BH-BUND-'], NRW: ['R-BVONRW-', 'BH-NRW-'], Bayern: ['R-BAYBHV-', 'BH-BY-'], BW: ['R-BVOBW-', 'BH-BW-'] };
const teilMit = (f, eid, empf) => f.erwartung.teile.some((t) => t.einwand_ids.includes(eid) && (!empf || t.empfehlung === empf));

// ---------------------------------------------------------------- Fälle laden
const datei = path.join(DIR, 'faelle.jsonl');
const roh = fs.readFileSync(datei, 'utf8');
if (roh.charCodeAt(0) === 0xfeff) fehler.push('faelle.jsonl: BOM vorhanden');
const faelle = [];
roh.split(/\r?\n/).forEach((l, i) => {
  if (!l.trim()) return;
  try { faelle.push(JSON.parse(l)); } catch (e) { fehler.push(`Zeile ${i + 1}: kein gültiges JSON (${e.message})`); }
});

const ids = new Set();
const EMPF = ['widersprechen', 'korrigieren', 'patient_informieren', 'pruefen', 'rueckfrage'];
for (const f of faelle) {
  const id = f.id || '(ohne id)';
  // Grundfelder
  if (!/^X-\d{4}$/.test(f.id || '')) F(id, 'id hat falsches Format');
  if (ids.has(f.id)) F(id, 'id doppelt'); ids.add(f.id);
  if (f.nachgestellt !== true) F(id, 'nachgestellt muss true sein');
  if (!['PKV', 'Beihilfe', 'Zusatz'].includes(f.kostentraeger)) F(id, 'kostentraeger ungültig');
  if (f.kostentraeger === 'Beihilfe' && !['Bund', 'NRW', 'Bayern', 'BW'].includes(f.land)) F(id, 'land fehlt/ungültig');
  if (f.kostentraeger !== 'Beihilfe' && f.land) F(id, 'land nur bei Beihilfe');
  if (typeof f.absender !== 'string' || !f.absender) F(id, 'absender fehlt');
  if (typeof f.schreiben !== 'string') { F(id, 'schreiben fehlt'); continue; }
  if (!['leicht', 'mittel', 'schwer'].includes(f.schwierigkeit)) F(id, 'schwierigkeit ungültig');
  if (!Array.isArray(f.tags)) F(id, 'tags fehlen');
  const er = f.erwartung || {};
  if (!EMPF.includes(er.empfehlung)) F(id, 'empfehlung ungültig');
  if (!er.kernaussage || typeof er.kernaussage !== 'string') F(id, 'kernaussage fehlt');
  if (!Array.isArray(er.teile) || !er.teile.length) F(id, 'teile fehlen');

  // ids in der Wissensbasis
  for (const e of er.einwand_ids || []) { if (!W[e]) F(id, `einwand_id ${e} existiert nicht`); else if (!e.startsWith('E-')) F(id, `${e} ist kein Einwand`); }
  for (const t of er.teile || []) for (const e of t.einwand_ids) { if (!W[e]) F(id, `teile: ${e} existiert nicht`); if (!(er.einwand_ids || []).includes(e)) F(id, `teile: ${e} fehlt in einwand_ids`); }
  if (er.empfehlung !== 'rueckfrage' && !(er.einwand_ids || []).length) F(id, 'einwand_ids leer');
  if (!Array.isArray(er.belege_erlaubt) || !er.belege_erlaubt.length) F(id, 'belege_erlaubt leer');
  for (const b of er.belege_erlaubt || []) {
    if (!W[b]) { F(id, `Beleg ${b} existiert nicht`); continue; }
    if (W[b].sicherheit === 'unsicher') F(id, `Beleg ${b} ist als unsicher markiert`);
    if (f.kostentraeger === 'Beihilfe' && b !== 'BH-BUND-INNENVERHAELTNIS') {
      for (const [l, pre] of Object.entries(LANDPRE)) if (l !== f.land && pre.some((p) => b.startsWith(p))) F(id, `Beleg ${b} passt nicht zum Land ${f.land}`);
    }
    if (f.kostentraeger !== 'Beihilfe' && (b.startsWith('BH-') || /^R-(BBHV|BAYBHV|BVONRW|BVOBW)-/.test(b))) F(id, `Beihilfe-Beleg ${b} in ${f.kostentraeger}-Fall`);
  }
  // Teil-Empfehlung und Gesamt-Empfehlung passen zusammen
  const prio = ['widersprechen', 'pruefen', 'korrigieren', 'patient_informieren', 'rueckfrage'];
  const erw = prio.find((p) => (er.teile || []).some((t) => t.empfehlung === p));
  if (erw !== er.empfehlung) F(id, `Gesamtempfehlung ${er.empfehlung} passt nicht zu den Teilen (${erw})`);

  // Rechnung
  const r = f.rechnung || {};
  if (!Array.isArray(r.positionen) || !r.positionen.length) { F(id, 'rechnung.positionen fehlen'); continue; }
  const s = r2(r.positionen.reduce((a, p) => a + p.betrag, 0));
  if (Math.abs(s - r.summe) > 0.005) F(id, `summe ${r.summe} != Summe der Positionen ${s}`);
  if (!(r.kuerzung >= 0)) F(id, 'kuerzung fehlt/negativ');
  if (r.kuerzung > r.summe + 0.005) F(id, `kuerzung ${r.kuerzung} > summe ${r.summe}`);
  const teilSumme = r2((er.teile || []).reduce((a, t) => a + (t.kuerzung || 0), 0));
  if (Math.abs(teilSumme - r.kuerzung) > 0.011) F(id, `Teilkürzungen ${teilSumme} != kuerzung ${r.kuerzung}`);
  if (!f.schreiben.includes(eurFest(r.summe))) F(id, `Rechnungssumme ${eurFest(r.summe)} steht nicht im Schreiben`);
  if (!f.schreiben.includes(eurFest(r.kuerzung))) F(id, `Kürzungsbetrag ${eurFest(r.kuerzung)} steht nicht im Schreiben`);
  for (const p of r.positionen) {
    if (!Number.isInteger(p.anzahl) || p.anzahl < 1) F(id, `${p.nr}: anzahl ungültig`);
    if (!(p.betrag > 0)) F(id, `${p.nr}: betrag ungültig`);
    const m = /^(GOZ|GOÄ) (\d{1,4}a?)$/.exec(p.nr);
    if (!m) { if (p.faktor !== null) F(id, `${p.nr}: Sachkosten ohne Faktor erwartet`); continue; }
    const nummer = m[2];
    const re = new RegExp(`(^|[^0-9])${nummer.replace(/a$/, '')}a?($|[^0-9])`);
    if (!re.test(f.schreiben)) F(id, `Gebührennummer ${p.nr} steht nicht im Schreiben`);
    if (typeof p.faktor !== 'number' || p.faktor < 1) F(id, `${p.nr}: faktor ungültig`);
    if (m[1] === 'GOZ' && p.faktor > 3.5 && !f.tags.includes('vereinbarung')) F(id, `${p.nr}: Faktor ${p.faktor} über 3,5 ohne Vereinbarung`);
    if (m[1] === 'GOÄ' && /^5\d{3}/.test(nummer) && p.faktor > 2.5) F(id, `${p.nr}: technischer GOÄ-Faktor über 2,5`);
    if (p.nr === 'GOZ 0110' && p.faktor !== 1) F(id, 'GOZ 0110 nur einfacher Satz');
    if (p.nr === 'GOZ 2290a' && p.faktor > 2.3) F(id, 'GOZ 2290a höchstens 2,3-fach');
    // Betrag gegen das amtliche Gebührenverzeichnis nachrechnen
    const g = GEB[`${m[1]} ${nummer.replace(/a$/, '')}`];
    if (!g) { F(id, `${p.nr}: Nummer fehlt in gebuehren.jsonl`); continue; }
    if (g.punktzahl == null) { F(id, `${p.nr}: keine amtliche Punktzahl (analog/frei) – Betrag nicht nachrechenbar`); continue; }
    if (g.nur_einfacher_satz && p.faktor !== 1) F(id, `${p.nr}: nur einfacher Satz berechnungsfähig, Faktor ${p.faktor}`);
    const hs = hoechstsatz(g);
    if (hs === null) F(id, `${p.nr}: Gebührenrahmen in gebuehren.jsonl nicht lesbar`);
    else if (p.faktor > hs + 1e-9 && !(m[1] === 'GOZ' && f.tags.includes('vereinbarung'))) F(id, `${p.nr}: Faktor ${p.faktor} über dem Höchstsatz ${hs}`);
    if (typeof p.faktor === 'number') {
      const soll = (gebuehrCent(g.punktzahl, g.punktwert_cent, p.faktor) * p.anzahl) / 100;
      const abw = Math.abs(r2(soll) - p.betrag);
      positionenGeprueft++;
      if (abw > maxBetragAbw) maxBetragAbw = abw;
      if (abw > 0.0049) F(id, `${p.nr}: Betrag ${p.betrag} weicht vom amtlichen Betrag ${r2(soll).toFixed(2)} ab (${g.punktzahl} Punkte × ${g.punktwert_cent} Cent × ${p.faktor} × ${p.anzahl})`);
    }
  }
  // Gebührenregeln aus positionen.jsonl / beschluesse.jsonl
  const P = (nr) => r.positionen.filter((p) => p.nr === nr);
  const z2030 = P('GOZ 2030').reduce((a, p) => a + p.anzahl, 0);
  if (z2030 > 8 && !teilMit(f, 'E-HAEUFIGKEIT', 'korrigieren')) F(id, 'GOZ 2030 mehr als 8x ohne erwartete Korrektur');
  if (P('GOZ 2197').length && P('GOZ 2000').length && !teilMit(f, 'E-2197-NEBEN-FUELLUNG', 'korrigieren')) F(id, '2197 neben 2000 ohne erwartete Korrektur');
  if (P('GOZ 0070').some((p) => p.anzahl > 1) && !teilMit(f, 'E-HAEUFIGKEIT', 'korrigieren')) F(id, '0070 mehrfach je Sitzung ohne Korrektur');
  if (P('GOZ 2400').some((p) => p.anzahl > 2) && !teilMit(f, 'E-HAEUFIGKEIT', 'korrigieren') && !teilMit(f, 'E-HAEUFIGKEIT', 'widersprechen')) F(id, '2400 mehr als 2x ohne Bewertung');
  if (r.positionen.some((p) => /Hygienepauschale/.test(p.bezeichnung || '')) && !teilMit(f, 'E-HYGIENEPAUSCHALE', 'korrigieren')) F(id, 'Hygienepauschale ohne erwartete Korrektur');
  for (const a of P('GOZ 9090')) for (const b of P('GOZ 9100')) if (a.zahn && b.zahn && quad(a.zahn) === quad(b.zahn) && !teilMit(f, 'E-ZIELLEISTUNG', 'korrigieren')) F(id, '9090 neben 9100 in derselben Kieferhälfte ohne Korrektur');
  if (P('GOZ 4070').length && P('GOZ 4138a').length && !teilMit(f, 'E-ZIELLEISTUNG', 'korrigieren')) F(id, '4070 neben 4138a ohne Korrektur');
  if (P('GOÄ 491').length && !teilMit(f, 'E-GOAE-POSITION', 'korrigieren')) F(id, 'GOÄ 491 ohne Korrektur');
  // Daten
  if (!/^202[56]-\d{2}-\d{2}$/.test(f.datum || '')) F(id, 'datum nicht in 2025–2026');
  if (!/^202[56]-\d{2}-\d{2}$/.test(r.datum || '')) F(id, 'Rechnungsdatum nicht in 2025–2026');
  if (r.datum > f.datum) F(id, 'Rechnung nach Schreiben datiert');
  if (f.kostentraeger === 'Beihilfe' && ['Bund', 'BW'].includes(f.land) && (er.einwand_ids || []).some((e) => ['E-BH-MATERIAL-LABOR', 'E-BH-IMPLANTAT'].includes(e)) && r.datum < '2026-01-05') F(id, 'Regel ab 1.1.2026 auf Behandlung vor 2026 angewandt');

  // Schreiben: Länge, Namen, Paragraphen, keine erfundenen Beschlüsse/Aktenzeichen
  const wz = woerter(f.schreiben);
  if (wz < 80 || wz > 300) F(id, `Schreiben hat ${wz} Wörter (80–300 erwartet)`);
  for (const re of sperrRe) {
    if (re.test(f.absender)) F(id, `absender enthält gesperrten Namen (${re.source})`);
    if (re.test(f.schreiben)) F(id, `schreiben enthält gesperrten Namen (${re.source})`);
  }
  const namen = f.schreiben.match(/\b(Frau|Herr|Herrn)\s+(?!\[Name\]|Dr\. \[Name\])\S+/g);
  if (namen) F(id, `möglicher Personenname: ${namen.join(', ')}`);
  for (const m of f.schreiben.matchAll(PARA_RE)) if (!paragraphGibtEs(m[1], m[2], m[3])) F(id, `zitierter Paragraph nicht in recht.jsonl: ${m[0]}`);
  if (/Beschluss(?:es)?\s*(Nr\.)?\s*\d/.test(f.schreiben)) F(id, 'Schreiben nennt eine Beschlussnummer');
  if (/\b\d{1,3}\s?[A-Z]{1,3}\s\d{1,5}\/\d{2}\b/.test(f.schreiben) || /\bAz\.\s/.test(f.schreiben)) F(id, 'Schreiben enthält ein Aktenzeichen-Muster');
  if (!f.schreiben.includes(f.absender)) F(id, 'Absender fehlt im Briefkopf');
}

// ---------------------------------------------------------------- Abdeckung und Dubletten
const abgedeckt = new Set(faelle.flatMap((f) => f.erwartung?.einwand_ids || []));
for (const e of EINWAENDE) if (!abgedeckt.has(e)) fehler.push(`Einwand ${e} kommt in keinem Fall vor`);

function schindeln(t) { const w = t.toLowerCase().replace(/[0-9.,€]+/g, '#').split(/\s+/); const s = new Set(); for (let i = 0; i + 4 <= w.length; i++) s.add(w.slice(i, i + 4).join(' ')); return s; }
const SH = faelle.map((f) => schindeln(f.schreiben || ''));
let maxSim = 0, paar = null;
for (let i = 0; i < SH.length; i++) for (let j = i + 1; j < SH.length; j++) {
  const a = SH[i], b = SH[j]; let n = 0; for (const x of a) if (b.has(x)) n++;
  const sim = n / (a.size + b.size - n);
  if (sim > maxSim) { maxSim = sim; paar = [faelle[i].id, faelle[j].id]; }
  if (sim >= 0.85) fehler.push(`Fast-Dublette ${faelle[i].id} / ${faelle[j].id} (Jaccard ${sim.toFixed(2)})`);
}
const texte = new Set();
for (const f of faelle) { if (texte.has(f.schreiben)) fehler.push(`${f.id}: identisches Schreiben`); texte.add(f.schreiben); }

// ================================================================ Zweite Säule: faelle_gutachten.jsonl
const GF = [];
{
  const dateiG = path.join(DIR, 'faelle_gutachten.jsonl');
  const rohG = fs.readFileSync(dateiG, 'utf8');
  if (rohG.charCodeAt(0) === 0xfeff) fehler.push('faelle_gutachten.jsonl: BOM vorhanden');
  rohG.split(/\r?\n/).forEach((l, i) => { if (!l.trim()) return; try { GF.push(JSON.parse(l)); } catch (e) { fehler.push(`faelle_gutachten.jsonl Zeile ${i + 1}: kein gültiges JSON (${e.message})`); } });
}
// zusätzliche Sperrliste: gesetzliche Krankenkassen und reale Körperschaften
const SPERR_GKV_I = ['AOK', 'Techniker Krankenkasse', 'Barmer', 'DAK', 'DAK-Gesundheit', 'KKH', 'Kaufmännische Krankenkasse', 'Handelskrankenkasse', 'hkk', 'HEK', 'IKK classic', 'IKK gesund plus', 'IKK Südwest', 'Knappschaft', 'Siemens-Betriebskrankenkasse', 'mhplus', 'Mobil Krankenkasse', 'VIACTIV', 'Pronova', 'Audi BKK', 'BKK firmus', 'Bosch BKK', 'BKK24', 'Salus BKK', 'Novitas', 'energie-BKK', 'BIG direkt', 'KZBV', 'Kassenzahnärztliche Bundesvereinigung', 'Gesundheitskasse'];
const SPERR_GKV_CS = ['TK', 'SBK', 'IKK', 'BKK', 'GEK', 'BEK'];
const sperrG = [...sperrRe, ...SPERR_GKV_I.map((n) => new RegExp(`(^|[^\\p{L}])${n}($|[^\\p{L}])`, 'iu')), ...SPERR_GKV_CS.map((n) => new RegExp(`(^|[^\\p{L}])${n}($|[^\\p{L}])`, 'u'))];
const KZV_RE = /(KZV|Kassenzahnärztliche Vereinigung)(?!\s+(Musterland|Beispielregion))\s+\p{Lu}/u;
const GEMPF = ['einspruch_obergutachten', 'neuer_antrag_mit_aenderungen', 'nachbesserung_anbieten', 'patient_informieren', 'einsicht_202_vvg', 'akzeptieren', 'rueckfrage'];
const GPRIO = ['einspruch_obergutachten', 'nachbesserung_anbieten', 'neuer_antrag_mit_aenderungen', 'akzeptieren', 'einsicht_202_vvg', 'patient_informieren', 'rueckfrage'];
const BEFUND_K = new Set(['', 'f', 'x', 'k', 'kw', 'ww', 'pw', 'ur', 't', 'tw', 'e', 'ew', 'b', 'i', 'ix', 'r', 'rw', 'sw', 'a']);
const TP_K = new Set(['', 'K', 'KV', 'PK', 'B', 'BV', 'T', 'TV', 'E', 'S', 'A', 'H', 'O', 'V']);
const FZ_RE = /^([1-7])\.(\d{1,2})$/;
const FDI = (z) => /^[1-4][1-8]$/.test(String(z));
const ENGINE_FELD = /^(r|zeile_?r|regelversorgung|festzuschuss.*|fz.*|festzuschuss_befunde)$/i;
const PARA_SGB = /§\s*(\d+[a-z]?)(?:\s*Abs\.\s*(\d+[a-z]?))?(?:\s*Satz\s*\d+)?\s+SGB V/g;
const IST_PLATZ = (s) => typeof s === 'string' && /\{\w+\}/.test(s);
function engineVerletzt(o, pfad = '') {
  if (Array.isArray(o)) return o.some((x) => engineVerletzt(x, pfad));
  if (o && typeof o === 'object') return Object.entries(o).some(([k, v]) => ENGINE_FELD.test(k) || ((k === 'feld' || k === 'name') && typeof v === 'string' && /festzuschuss|zeile ?r|regelversorgung/i.test(v)) || engineVerletzt(v, pfad + '.' + k));
  return false;
}
function hatPlatzhalter(o) { if (Array.isArray(o)) return o.some(hatPlatzhalter); if (o && typeof o === 'object') return Object.values(o).some(hatPlatzhalter); return IST_PLATZ(o); }
// Passt eine Operation des Falls zu einer Schablone aus gutachter_aenderungen.jsonl?
function passtSchablone(t, o) {
  if (typeof t === 'string') {
    if (!IST_PLATZ(t)) return t === o;
    if (/^\{\w+\}$/.test(t)) return o !== undefined && o !== null && typeof o !== 'object';
    const re = new RegExp('^' + t.split(/\{\w+\}/).map((x) => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&')).join('.+') + '$');
    return typeof o === 'string' && re.test(o);
  }
  if (Array.isArray(t)) { if (!Array.isArray(o)) return false; if (t.length === 1 && IST_PLATZ(t[0])) return o.length >= 1 && o.every((x) => passtSchablone(t[0], x)); return t.length === o.length && t.every((x, i) => passtSchablone(x, o[i])); }
  if (t && typeof t === 'object') {
    if (!o || typeof o !== 'object') return false;
    const tk = Object.keys(t).filter((k) => k !== 'je'); const ok = Object.keys(o).filter((k) => !['quelle', 'offen'].includes(k));
    if (tk.length !== ok.length || !tk.every((k) => ok.includes(k))) return false;
    return tk.every((k) => passtSchablone(t[k], o[k]));
  }
  return t === o;
}
const gids = new Set(); const GT = (id, m) => F(id, m);
for (const f of GF) {
  const id = f.id || '(ohne id)';
  if (!/^XG-\d{4}$/.test(f.id || '')) GT(id, 'id hat falsches Format');
  if (gids.has(f.id)) GT(id, 'id doppelt'); gids.add(f.id);
  if (f.nachgestellt !== true) GT(id, 'nachgestellt muss true sein');
  if (f.saeule !== 'gutachten') GT(id, 'saeule muss „gutachten“ sein');
  if (!['planungsgutachten_kasse', 'maengelgutachten', 'beratungszahnarzt_pkv'].includes(f.bereich)) GT(id, 'bereich ungültig');
  if (!['GKV', 'PKV', 'Beihilfe', 'Zusatz', 'Privatpatient'].includes(f.kostentraeger)) GT(id, 'kostentraeger ungültig');
  if (f.kostentraeger === 'Beihilfe' && !f.land) GT(id, 'land fehlt bei Beihilfe');
  if (typeof f.schreiben !== 'string' || !f.schreiben) { GT(id, 'schreiben fehlt'); continue; }
  if (!f.plan || typeof f.plan !== 'object') { GT(id, 'plan fehlt'); continue; }
  if (!['leicht', 'mittel', 'schwer'].includes(f.schwierigkeit)) GT(id, 'schwierigkeit ungültig');
  const er = f.erwartung || {};
  if (!GEMPF.includes(er.empfehlung)) GT(id, `empfehlung ${er.empfehlung} ungültig`);
  if (!['ja', 'teilweise', 'nein', 'offen'].includes(er.gutachter_hat_recht)) GT(id, 'gutachter_hat_recht ungültig');
  if (!['Praxis', 'Patient'].includes(er.wer_handelt)) GT(id, 'wer_handelt ungültig');
  if (!er.kernaussage) GT(id, 'kernaussage fehlt');
  // Gutachten-Einwände
  if (!Array.isArray(er.gutachten_einwand_ids)) GT(id, 'gutachten_einwand_ids fehlen');
  if (er.empfehlung !== 'rueckfrage' && !(er.gutachten_einwand_ids || []).length) GT(id, 'gutachten_einwand_ids leer');
  for (const e of er.gutachten_einwand_ids || []) {
    const o = W[e];
    if (!o) { GT(id, `gutachten_einwand_id ${e} existiert nicht`); continue; }
    if (o.art !== 'gutachten_einwand') GT(id, `${e} ist kein Gutachten-Einwand`);
    if (o.bereich !== f.bereich) GT(id, `${e}: bereich ${o.bereich} passt nicht zu ${f.bereich}`);
    if (!(o.kostentraeger || []).includes(f.kostentraeger)) GT(id, `${e}: Kostenträger ${f.kostentraeger} nicht vorgesehen`);
  }
  // Gutachteränderungen und Operationen
  const gaIds = er.gutachter_aenderung_ids || [];
  for (const g of gaIds) {
    const o = W[g];
    if (!o) { GT(id, `gutachter_aenderung_id ${g} existiert nicht`); continue; }
    if (o.art !== 'gutachter_aenderung') GT(id, `${g} ist keine Gutachteränderung`);
    if (!(er.gutachten_einwand_ids || []).some((e) => (o.gutachten_einwand_ids || []).includes(e) || (W[e]?.gutachter_aenderung_ids || []).includes(g))) GT(id, `${g} gehört zu keinem der Gutachten-Einwände`);
    const vb = o.vorbedingung || {};
    if (vb.plan_art && !vb.plan_art.includes(f.plan.art)) GT(id, `${g}: Planart ${f.plan.art} erfüllt die Vorbedingung nicht`);
    if (vb.register_status && f.plan.register_status && !vb.register_status.includes(f.plan.register_status)) GT(id, `${g}: Status ${f.plan.register_status} erfüllt die Vorbedingung nicht`);
    if (vb.gutachten_ergebnis && f.gutachten_ergebnis && !vb.gutachten_ergebnis.includes(f.gutachten_ergebnis)) GT(id, `${g}: Gutachtenergebnis ${f.gutachten_ergebnis} erfüllt die Vorbedingung nicht`);
  }
  const ops = er.erwartete_planaenderung || [];
  if (!Array.isArray(ops)) GT(id, 'erwartete_planaenderung ist keine Liste');
  if (er.empfehlung === 'neuer_antrag_mit_aenderungen' && (!ops.length || !gaIds.length)) GT(id, 'neuer Antrag ohne Gutachteränderung');
  if (er.gutachter_hat_recht === 'nein' && (ops.length || gaIds.length)) GT(id, 'Gutachter hat nicht recht, trotzdem Planänderung');
  for (const o of ops) {
    if (!gaIds.includes(o.quelle)) { GT(id, `Operation ${o.op} ohne passende Quelle (${o.quelle})`); continue; }
    if (engineVerletzt(o)) GT(id, `Operation aus ${o.quelle} setzt Zeile R oder Festzuschuss direkt`);
    if (hatPlatzhalter(o) && !o.offen) GT(id, `Operation aus ${o.quelle} enthält unaufgelösten Platzhalter`);
    const schab = (W[o.quelle]?.operationen || []);
    if (!schab.some((t) => passtSchablone(t, o))) GT(id, `Operation ${JSON.stringify(o).slice(0, 80)} passt zu keiner Schablone in ${o.quelle}`);
    if (o.op === 'weg' && o.nr && !(f.plan.positionen || []).some((p) => p.nr === o.nr)) GT(id, `${o.quelle}: Position ${o.nr} steht nicht im Plan`);
    if (o.zahn !== undefined && o.zahn !== '' && !IST_PLATZ(o.zahn)) {
      if (!f.plan.zaehne || !f.plan.zaehne[o.zahn]) GT(id, `Operation an Zahn ${o.zahn}, der nicht im Plan steht`);
      if (!new RegExp(`(^|[^0-9])${o.zahn}([^0-9]|$)`).test(f.schreiben)) GT(id, `Zahn ${o.zahn} der Operation steht nicht im Gutachten`);
      const vb = W[o.quelle]?.vorbedingung || {};
      if (vb.zahn_befund_vorher && f.plan.zaehne?.[o.zahn] && !vb.zahn_befund_vorher.includes(f.plan.zaehne[o.zahn].befund)) GT(id, `${o.quelle}: Befund vorher an ${o.zahn} (${f.plan.zaehne[o.zahn].befund}) erfüllt die Vorbedingung nicht`);
    }
    for (const zz of [...(o.entfernen || [])]) if (!IST_PLATZ(zz) && !(f.plan.klinisch?.[o.feld] || []).includes(zz)) GT(id, `${o.quelle}: ${zz} steht nicht in klinisch.${o.feld}`);
  }
  // Teile (Mehrfachgutachten)
  if (er.teile) {
    const erw = GPRIO.find((p) => er.teile.some((t) => t.empfehlung === p));
    if (erw !== er.empfehlung) GT(id, `Gesamtempfehlung ${er.empfehlung} passt nicht zu den Teilen (${erw})`);
    for (const t of er.teile) for (const g of t.gutachter_aenderung_ids || []) if (!gaIds.includes(g)) GT(id, `Teil-Gutachteränderung ${g} fehlt in gutachter_aenderung_ids`);
  }
  // Belege
  if (!Array.isArray(er.belege_erlaubt) || !er.belege_erlaubt.length) GT(id, 'belege_erlaubt leer');
  for (const b of er.belege_erlaubt || []) {
    if (!W[b]) { GT(id, `Beleg ${b} existiert nicht`); continue; }
    if (W[b].sicherheit === 'unsicher') GT(id, `Beleg ${b} ist als unsicher markiert`);
    if (f.kostentraeger === 'Beihilfe' && /^(R-VVG-|R-MBKK-|F-PKV-)/.test(b)) GT(id, `PKV-Beleg ${b} in Beihilfe-Fall`);
    if (f.kostentraeger === 'GKV' && /^(R-VVG-|R-MBKK-|F-PKV-|R-BBHV-|BH-)/.test(b)) GT(id, `PKV-/Beihilfe-Beleg ${b} in GKV-Fall`);
  }
  // Plan: Kürzel, Zähne, Festzuschüsse
  const P = f.plan;
  for (const [z, e] of Object.entries(P.zaehne || {})) {
    if (!FDI(z)) GT(id, `Plan: ${z} ist keine FDI-Zahnnummer`);
    if (P.art === 'HKP' || P.art === 'Privatplan') {
      if (!BEFUND_K.has(e.befund)) GT(id, `Plan: Befund-Kürzel „${e.befund}“ an ${z} unbekannt`);
      if (!TP_K.has(e.planung)) GT(id, `Plan: TP-Kürzel „${e.planung}“ an ${z} unbekannt`);
    }
  }
  if (P.art === 'HKP' && f.kostentraeger === 'GKV') {
    const fzb = P.festzuschuss_befunde || [];
    const ausnahme = (geId) => (er.gutachten_einwand_ids || []).includes(geId) && ['ja', 'teilweise'].includes(er.gutachter_hat_recht);
    const anz32 = { OK: 0, UK: 0 };
    for (const b of fzb) {
      if (!FZ_RE.test(b.befund)) GT(id, `Festzuschuss-Befund ${b.befund} ungültig`);
      for (const z of b.zaehne) if (!FDI(z)) GT(id, `Festzuschuss ${b.befund}: ${z} keine FDI-Nummer`);
      const z0 = b.zaehne[0]; const be = P.zaehne?.[z0]?.befund; const tp = P.zaehne?.[z0]?.planung || '';
      if (b.befund === '1.1' && !['ww', 'kw', 'ur'].includes(be)) GT(id, `1.1 an ${z0} ohne Befund ww/kw/ur`);
      if (b.befund === '1.2' && be !== 'pw') GT(id, `1.2 an ${z0} ohne Befund pw`);
      if (b.befund === '1.3' && (!b.zaehne.every((z) => /^(1[1-5]|2[1-5]|3[1-4]|4[1-4])$/.test(z)) || !/V/.test(tp))) GT(id, `1.3 an ${z0} außerhalb des Verblendbereichs oder ohne Verblendung`);
      if (b.befund === '1.4' && !(P.klinisch?.stiftKonfektioniert || []).includes(z0)) GT(id, `1.4 an ${z0} ohne konfektionierten Stift`);
      if (b.befund === '1.5' && !(P.klinisch?.stiftGegossen || []).includes(z0)) GT(id, `1.5 an ${z0} ohne gegossenen Stift`);
      if (b.befund === '2.6' && !(P.klinisch?.disparallel || []).length) GT(id, '2.6 ohne disparallele Pfeiler');
      if (b.befund === '3.2') { if (!/^[1-4][34]$/.test(z0)) GT(id, `3.2 an ${z0} (nur Eckzahn oder erster Prämolar)`); anz32[Number(z0[0]) <= 2 ? 'OK' : 'UK']++; }
      if (b.befund === '4.5' && !P.klinisch?.metallbasisOK && !P.klinisch?.metallbasisUK) GT(id, '4.5 ohne Metallbasis');
      if (b.befund === '4.9' && !P.klinisch?.stuetzstift) GT(id, '4.9 ohne Stützstift');
      if (b.befund.startsWith('5.') && !P.weitere?.interimOK && !P.weitere?.interimUK) GT(id, `${b.befund} ohne Interimsversorgung`);
    }
    for (const k of ['OK', 'UK']) if (anz32[k] > 2 && !ausnahme('GE-ZE-TELESKOP-STATT-MODELLGUSS')) GT(id, `3.2 im ${k} mehr als zweimal ohne erwartete Korrektur`);
    for (const z of P.klinisch?.stiftGegossen || []) if (!fzb.some((b) => b.befund === '1.5' && b.zaehne.includes(z))) GT(id, `gegossener Stift ${z} ohne 1.5`);
    for (const z of P.klinisch?.stiftKonfektioniert || []) if (!fzb.some((b) => b.befund === '1.4' && b.zaehne.includes(z))) GT(id, `konfektionierter Stift ${z} ohne 1.4`);
    if ((P.klinisch?.disparallel || []).length && !fzb.some((b) => b.befund === '2.6')) GT(id, 'disparallel ohne 2.6');
  }
  // Daten
  if (!/^202[56]-\d{2}-\d{2}$/.test(f.datum || '')) GT(id, 'datum nicht in 2025–2026');
  if (P.datum && P.datum > f.datum) GT(id, 'Plan nach dem Gutachten datiert');
  if (f.zugang && f.zugang < f.datum) GT(id, 'Zugang vor dem Gutachtendatum');
  // Text: Länge, Namen, Paragraphen
  const wz = woerter(f.schreiben);
  if (wz < 50 || wz > 400) GT(id, `Schreiben hat ${wz} Wörter (50–400 erwartet)`);
  for (const re of sperrG) { if (re.test(f.absender)) GT(id, `absender enthält gesperrten Namen (${re.source})`); if (re.test(f.schreiben)) GT(id, `schreiben enthält gesperrten Namen (${re.source})`); }
  if (KZV_RE.test(f.schreiben)) GT(id, 'reale KZV-Bezeichnung im Schreiben');
  const namen = f.schreiben.match(/\b(Frau|Herr|Herrn)\s+(?!\[Name\]|Dr\. \[Name\]|Kollegin|Kollege)\S+/g);
  if (namen) GT(id, `möglicher Personenname: ${namen.join(', ')}`);
  const drs = f.schreiben.match(/\bDr\.\s+(?!Muster\b|\[Name\])\S+/g);
  if (drs) GT(id, `Arztname außer „Dr. Muster“: ${drs.join(', ')}`);
  if (!f.schreiben.includes(f.absender)) GT(id, 'Absender fehlt im Schreiben');
  for (const m of f.schreiben.matchAll(PARA_RE)) if (!paragraphGibtEs(m[1], m[2], m[3])) GT(id, `zitierter Paragraph nicht in recht.jsonl: ${m[0]}`);
  for (const m of f.schreiben.matchAll(PARA_SGB)) if (!RECHT_IDS.some((r) => r === `R-SGBV-${m[1]}${m[2] ? '-' + m[2] : ''}` || r.startsWith(`R-SGBV-${m[1]}${m[2] ? '-' + m[2] : ''}-`) || (!m[2] && r.startsWith(`R-SGBV-${m[1]}-`)))) GT(id, `zitierter Paragraph nicht in recht.jsonl: ${m[0]}`);
  if (/\b[A-Z]{1,3}\s\d{1,3}\s[A-Z]{1,3}\s\d{1,5}\/\d{2}\b/.test(f.schreiben) || /\bAz\.\s/.test(f.schreiben)) GT(id, 'Schreiben enthält ein Aktenzeichen-Muster');
}
const gAbgedeckt = new Set(GF.flatMap((f) => f.erwartung?.gutachten_einwand_ids || []));
const GE_ALLE = Object.values(W).filter((o) => o.art === 'gutachten_einwand').map((o) => o.id);
for (const e of GE_ALLE) if (!gAbgedeckt.has(e)) warn.push(`Gutachten-Einwand ${e} kommt in keinem Gutachten-Fall vor`);
const SHG = GF.map((f) => schindeln(f.schreiben || ''));
let maxSimG = 0, paarG = null;
for (let i = 0; i < SHG.length; i++) for (let j = i + 1; j < SHG.length; j++) {
  const a = SHG[i], b = SHG[j]; let n = 0; for (const x of a) if (b.has(x)) n++;
  const sim = n / (a.size + b.size - n);
  if (sim > maxSimG) { maxSimG = sim; paarG = [GF[i].id, GF[j].id]; }
  if (sim >= 0.85) fehler.push(`Fast-Dublette ${GF[i].id} / ${GF[j].id} (Jaccard ${sim.toFixed(2)})`);
}

// ---------------------------------------------------------------- Ausgabe
const zaehl = (fn) => faelle.reduce((m, f) => { for (const k of [].concat(fn(f))) m[k] = (m[k] || 0) + 1; return m; }, {});
const zaehlG = (fn) => GF.reduce((m, f) => { for (const k of [].concat(fn(f))) m[k] = (m[k] || 0) + 1; return m; }, {});
console.log(`Fälle: ${faelle.length}`);
console.log('Kostenträger:', zaehl((f) => f.kostentraeger));
console.log('Beihilfe-Land:', zaehl((f) => f.land || []));
console.log('Empfehlung:', zaehl((f) => f.erwartung.empfehlung));
console.log('Kostenträger hat recht:', zaehl((f) => f.erwartung.kostentraeger_hat_recht));
console.log('Schwierigkeit:', zaehl((f) => f.schwierigkeit));
console.log(`Einwände abgedeckt: ${abgedeckt.size}/${EINWAENDE.length}`);
console.log(`Größte Ähnlichkeit zweier Schreiben: ${maxSim.toFixed(2)} (${paar?.join(' / ')})`);
console.log(`Gebührenpositionen nachgerechnet: ${positionenGeprueft}, größte Abweichung vom amtlichen Betrag: ${maxBetragAbw.toFixed(2)} €`);
console.log(`\nGutachten-Fälle: ${GF.length}`);
console.log('Bereich/Teilbereich:', zaehlG((f) => `${f.bereich}/${f.teilbereich}`));
console.log('Kostenträger:', zaehlG((f) => f.kostentraeger));
console.log('Empfehlung:', zaehlG((f) => f.erwartung.empfehlung));
console.log('Gutachter hat recht:', zaehlG((f) => f.erwartung.gutachter_hat_recht));
console.log('Wer handelt:', zaehlG((f) => f.erwartung.wer_handelt));
console.log(`Mehrfachgutachten: ${GF.filter((f) => f.erwartung.teile).length}, mit Planänderung: ${GF.filter((f) => f.erwartung.erwartete_planaenderung.length).length}`);
console.log(`Gutachten-Einwände abgedeckt: ${gAbgedeckt.size}/${GE_ALLE.length}`);
console.log(`Größte Ähnlichkeit zweier Gutachten-Schreiben: ${maxSimG.toFixed(2)} (${paarG?.join(' / ')})`);
for (const w of warn) console.log('WARNUNG', w);
if (fehler.length) {
  console.log(`\n${fehler.length} Fehler:`);
  for (const e of fehler.slice(0, 80)) console.log(' -', e);
  process.exit(1);
}
console.log('\nOK: alle Prüfungen bestanden.');
