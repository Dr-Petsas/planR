#!/usr/bin/env node
// Prüft die CheckR-Wissensbasis: node pruefen.mjs  (Exitcode 1 bei Fehlern)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PRAEFIX = {
  'recht.jsonl': 'R-', 'urteile.jsonl': 'U-', 'beschluesse.jsonl': 'B-', 'kommentare.jsonl': 'K-', 'positionen.jsonl': 'P-',
  'einwaende.jsonl': 'E-', 'beihilfe.jsonl': 'BH-', 'fristen_verfahren.jsonl': 'F-', 'textbausteine.jsonl': 'T-',
  'glossar.jsonl': 'G-', 'versicherer.jsonl': 'V-', 'gebuehren.jsonl': 'GZ-',
  // Säule "Gutachten und Konter" (30.11.2026)
  'gutachten_einwaende.jsonl': 'GE-', 'gutachter_aenderungen.jsonl': 'GA-', 'leitlinien.jsonl': 'L-',
};
const URL_OPTIONAL = new Set(['textbausteine.jsonl', 'glossar.jsonl']);
const TEXTFELDER = ['id', 'art', 'titel', 'kurz', 'text', 'quelle_name', 'quelle_url', 'stand_datum', 'sicherheit'];
const ARRAYFELDER = ['einwand_ids', 'gebuehren_nr', 'tags'];
const SICHERHEIT = new Set(['belegt', 'nur_sekundaerquelle', 'unsicher']);
const ERGEBNIS = new Set(['fuer_zahnarzt_patient', 'fuer_versicherer', 'gemischt', 'offen']);
const EMPFEHLUNG = new Set(['widersprechen', 'korrigieren', 'patient_informieren', 'pruefen']);
const WIRKUNG = new Set(['pro_praxis', 'contra_praxis', 'neutral']);
const KOSTENTRAEGER = new Set(['PKV', 'Beihilfe', 'Zusatz']);
const VERWEISFELDER = ['einwand_ids', 'recht_ids', 'urteil_ids', 'beschluss_ids', 'kommentar_ids', 'positions_ids', 'textbaustein_ids', 'siehe_ids', 'belege',
  'leitlinie_ids', 'gutachter_aenderung_ids', 'gutachten_einwand_ids', 'beleg_ids'];
// Gutachten-Säule
const GE_BEREICH = new Set(['planungsgutachten_kasse', 'maengelgutachten', 'beratungszahnarzt_pkv']);
const GE_KOSTENTRAEGER = new Set(['GKV', 'PKV', 'Beihilfe', 'Zusatz', 'Privatpatient']);
const GE_EMPFEHLUNG = new Set(['einspruch', 'neuer_antrag', 'korrigieren', 'nachbessern', 'widersprechen', 'patient_informieren', 'pruefen']);
const GE_WER = new Set(['Praxis', 'Patient']);
const GA_BEREICH = new Set(['ZE', 'PAR', 'KFO', 'KB', 'alle']);
// Operationen, die es in der KI-Zeile (KiSchritt) heute gibt; alles andere braucht "neu": true
const GA_OP_KISCHRITT = new Set(['zahn', 'schalter', 'hinzu', 'setze', 'weg', 'zurueck']);
const GA_OP_NEU = new Set(['klinisch', 'weitere', 'status', 'aufgabe', 'feld', 'unversorgt', 'verwaltung', 'gutachten', 'keine', 'kopie_als_aenderungsantrag', 'auflagen_anwenden']);
const GA_ZAHN_FELDER = new Set(['befund', 'planung', 'brueckeAnfang', 'brueckeEnde', 'werkstoff', 'zahnstatus']);
// Ziele, die nur die Engine setzen darf (Zeile R, Festzuschuss-Befunde)
const GA_VERBOTEN = new Set(['r', 'zeiler', 'zeile_r', 'regelversorgung', 'festzuschuss', 'festzuschuesse', 'befunde', 'fz', 'fzbefunde']);
const GA_PLANAENDERND = new Set(['zahn', 'klinisch', 'weitere', 'unversorgt', 'verwaltung', 'hinzu', 'weg', 'setze']);

const fehler = [];
const warnungen = [];
const alle = new Map(); // id -> {datei, eintrag}
const daten = {};

// 1. Dateien lesen und parsen
const vorhandene = fs.readdirSync(DIR).filter(f => f.endsWith('.jsonl'));
for (const soll of Object.keys(PRAEFIX)) if (!vorhandene.includes(soll)) fehler.push(`${soll}: Datei fehlt`);
for (const datei of vorhandene) {
  if (!PRAEFIX[datei]) { warnungen.push(`${datei}: unbekannte Datei, nicht geprüft`); continue; }
  const roh = fs.readFileSync(path.join(DIR, datei), 'utf8');
  if (roh.charCodeAt(0) === 0xfeff) fehler.push(`${datei}: enthält BOM`);
  const zeilen = roh.split('\n');
  daten[datei] = [];
  zeilen.forEach((z, i) => {
    if (!z.trim()) return;
    let e;
    try { e = JSON.parse(z); } catch (err) { fehler.push(`${datei}:${i + 1}: JSON-Fehler: ${err.message}`); return; }
    daten[datei].push(e);
    const wo = `${datei}:${i + 1} (${e.id ?? '?'})`;
    // 2. Basisfelder
    for (const f of TEXTFELDER) {
      if (!(f in e)) { fehler.push(`${wo}: Feld ${f} fehlt`); continue; }
      if (typeof e[f] !== 'string') { fehler.push(`${wo}: Feld ${f} ist kein Text`); continue; }
      if (!e[f].trim() && !(f === 'quelle_url' && URL_OPTIONAL.has(datei))) fehler.push(`${wo}: Feld ${f} ist leer`);
    }
    for (const f of ARRAYFELDER) if (!Array.isArray(e[f])) fehler.push(`${wo}: Feld ${f} fehlt oder ist keine Liste`);
    if (e.sicherheit && !SICHERHEIT.has(e.sicherheit)) fehler.push(`${wo}: sicherheit "${e.sicherheit}" unzulässig`);
    if (typeof e.id === 'string' && !e.id.startsWith(PRAEFIX[datei])) fehler.push(`${wo}: id hat nicht das Präfix ${PRAEFIX[datei]}`);
    if (e.quelle_url && !/^https?:\/\//.test(e.quelle_url)) fehler.push(`${wo}: quelle_url ist keine http(s)-Adresse`);
    if (typeof e.kurz === 'string' && e.kurz.length > 450) warnungen.push(`${wo}: kurz ist länger als 450 Zeichen`);
    // 3. Eindeutige ids
    if (typeof e.id === 'string') {
      if (alle.has(e.id)) fehler.push(`${wo}: id doppelt (auch in ${alle.get(e.id).datei})`);
      else alle.set(e.id, { datei, e });
    }
  });
}

// 4. Typspezifische Prüfungen
for (const e of daten['urteile.jsonl'] ?? []) {
  const wo = `urteile.jsonl (${e.id})`;
  for (const f of ['gericht', 'datum', 'aktenzeichen']) if (typeof e[f] !== 'string' || !e[f].trim()) fehler.push(`${wo}: ${f} fehlt oder leer`);
  if (!ERGEBNIS.has(e.ergebnis)) fehler.push(`${wo}: ergebnis "${e.ergebnis}" unzulässig`);
  if (typeof e.verifiziert !== 'boolean') fehler.push(`${wo}: verifiziert ist kein Wahrheitswert`);
  if (typeof e.veraltet !== 'boolean') fehler.push(`${wo}: veraltet ist kein Wahrheitswert`);
  if (e.veraltet && !String(e.veraltet_grund ?? '').trim()) fehler.push(`${wo}: veraltet ohne veraltet_grund`);
  if (typeof e.leitsatz_eigene_worte !== 'string' || !e.leitsatz_eigene_worte.trim()) fehler.push(`${wo}: leitsatz_eigene_worte fehlt`);
  if (e.datum !== 'unbekannt' && !/^\d{4}-\d{2}-\d{2}$/.test(e.datum ?? '')) fehler.push(`${wo}: datum nicht im Format JJJJ-MM-TT oder "unbekannt"`);
  for (const v of e.vorinstanzen ?? []) if (!v.gericht || !v.datum || !v.aktenzeichen) fehler.push(`${wo}: Vorinstanz unvollständig`);
}
for (const e of daten['einwaende.jsonl'] ?? []) {
  const wo = `einwaende.jsonl (${e.id})`;
  if (!EMPFEHLUNG.has(e.empfehlung)) fehler.push(`${wo}: empfehlung "${e.empfehlung}" unzulässig`);
  if (!Array.isArray(e.kostentraeger) || !e.kostentraeger.length || e.kostentraeger.some(k => !KOSTENTRAEGER.has(k))) fehler.push(`${wo}: kostentraeger unzulässig`);
  for (const f of ['einwand_typ', 'typische_formulierung_versicherer', 'wann_berechtigt']) if (!String(e[f] ?? '').trim()) fehler.push(`${wo}: ${f} fehlt`);
  if (!Array.isArray(e.gegenargumente)) fehler.push(`${wo}: gegenargumente keine Liste`);
  for (const g of e.gegenargumente ?? []) if (!String(g.argument ?? '').trim() || !Array.isArray(g.belege)) fehler.push(`${wo}: gegenargument ohne argument/belege`);
}
const typen = new Set();
for (const e of daten['einwaende.jsonl'] ?? []) { if (typen.has(e.einwand_typ)) fehler.push(`einwaende.jsonl (${e.id}): einwand_typ doppelt`); typen.add(e.einwand_typ); }
for (const e of daten['beschluesse.jsonl'] ?? []) {
  if (!WIRKUNG.has(e.wirkung)) fehler.push(`beschluesse.jsonl (${e.id}): wirkung "${e.wirkung}" unzulässig`);
  if (!Number.isInteger(e.nummer)) fehler.push(`beschluesse.jsonl (${e.id}): nummer fehlt`);
}
for (const e of daten['textbausteine.jsonl'] ?? []) if (e.status !== 'entwurf, vom Zahnarzt zu prüfen') fehler.push(`textbausteine.jsonl (${e.id}): status muss "entwurf, vom Zahnarzt zu prüfen" sein`);
for (const e of daten['beihilfe.jsonl'] ?? []) for (const f of ['land', 'thema', 'regel']) if (!String(e[f] ?? '').trim()) fehler.push(`beihilfe.jsonl (${e.id}): ${f} fehlt`);
for (const e of daten['recht.jsonl'] ?? []) for (const f of ['norm', 'paragraph', 'fassung']) if (!String(e[f] ?? '').trim()) fehler.push(`recht.jsonl (${e.id}): ${f} fehlt`);
for (const e of daten['positionen.jsonl'] ?? []) if (!String(e.nummer ?? '').trim() || !String(e.leistung_kurz ?? '').trim()) fehler.push(`positionen.jsonl (${e.id}): nummer/leistung_kurz fehlt`);

// 4b. Gebührenverzeichnis (gebuehren.jsonl): Nummern, Punktzahlen, Beträge
// Betrag = Punktzahl × Punktwert × Faktor, kaufmännisch auf volle Cent gerundet (§ 5 Abs. 1 GOZ/GOÄ); ganzzahlig gerechnet.
const PUNKTWERT_E5 = { GOZ: 562421n, 'GOÄ': 582873n }; // 5,62421 bzw. 5,82873 Cent in 1/100000 Cent
const BETRAGSFELDER = { betrag_1_0: 10n, betrag_1_8: 18n, betrag_2_3: 23n, betrag_2_5: 25n, betrag_3_5: 35n };
const GOZ_ANZAHL = 215; // Nummern im amtlichen GOZ-Gebührenverzeichnis (Anlage 1, Fassung 2012)
const sollBetrag = (pz, vz, f) => Number((BigInt(pz) * PUNKTWERT_E5[vz] * f + 500000n) / 1000000n) / 100;
const gebNr = new Set();
const gozNummern = new Set((daten['gebuehren.jsonl'] ?? []).filter(e => e.art === 'gebuehr' && e.verzeichnis === 'GOZ').map(e => e.nummer));
for (const e of daten['gebuehren.jsonl'] ?? []) {
  const wo = `gebuehren.jsonl (${e.id})`;
  if (!['GOZ', 'GOÄ'].includes(e.verzeichnis)) { fehler.push(`${wo}: verzeichnis "${e.verzeichnis}" unzulässig`); continue; }
  if (!String(e.abschnitt ?? '').trim()) fehler.push(`${wo}: abschnitt fehlt`);
  if (e.art === 'gebuehr_abschnitt_bestimmungen') continue;
  if (e.art !== 'gebuehr') { fehler.push(`${wo}: art "${e.art}" unzulässig`); continue; }
  const kurzVz = e.verzeichnis === 'GOZ' ? 'GOZ' : 'GOAE';
  if (e.id !== `GZ-${kurzVz}-${e.nummer}`) fehler.push(`${wo}: id passt nicht zu verzeichnis/nummer`);
  const schluessel = `${e.verzeichnis} ${e.nummer}`;
  if (gebNr.has(schluessel)) fehler.push(`${wo}: Nummer ${schluessel} doppelt`);
  gebNr.add(schluessel);
  if (!e.gebuehren_nr.includes(schluessel)) fehler.push(`${wo}: gebuehren_nr enthält nicht "${schluessel}"`);
  if (!String(e.leistungsbeschreibung ?? '').trim()) fehler.push(`${wo}: leistungsbeschreibung fehlt`);
  if (!Array.isArray(e.abrechnungsbestimmungen)) fehler.push(`${wo}: abrechnungsbestimmungen keine Liste`);
  if (typeof e.nur_einfacher_satz !== 'boolean') fehler.push(`${wo}: nur_einfacher_satz kein Wahrheitswert`);
  const pwSoll = e.verzeichnis === 'GOZ' ? 5.62421 : 5.82873;
  if (e.punktwert_cent !== pwSoll) fehler.push(`${wo}: punktwert_cent muss ${pwSoll} sein`);
  const pz = e.punktzahl;
  if (!(pz === null || (Number.isInteger(pz) && pz > 0))) { fehler.push(`${wo}: punktzahl muss positive ganze Zahl oder null sein`); continue; }
  const vorhanden = Object.keys(BETRAGSFELDER).filter(f => f in e);
  const pflicht = e.verzeichnis === 'GOZ' ? ['betrag_1_0', 'betrag_2_3', 'betrag_3_5'] : ['betrag_1_0'];
  for (const f of pflicht) if (!(f in e)) fehler.push(`${wo}: ${f} fehlt`);
  if (e.verzeichnis === 'GOÄ' && vorhanden.length !== 3) fehler.push(`${wo}: GOÄ braucht betrag_1_0 und genau zwei weitere Betragsfelder`);
  for (const f of vorhanden) {
    const v = e[f];
    if (pz === null) { if (v !== null) fehler.push(`${wo}: ${f} muss null sein, weil punktzahl null ist`); continue; }
    if (typeof v !== 'number' || !Number.isFinite(v)) { fehler.push(`${wo}: ${f} ist keine Zahl`); continue; }
    const soll = sollBetrag(pz, e.verzeichnis, BETRAGSFELDER[f]);
    if (Math.abs(v - soll) > 0.0001) fehler.push(`${wo}: ${f} = ${v}, berechnet ${soll}`);
  }
  if (pz === null && !String(e.betrag_hinweis ?? '').trim()) fehler.push(`${wo}: ohne Punktzahl ist betrag_hinweis Pflicht`);
  for (const n of e.in_bestimmungen_von ?? []) if (!gozNummern.has(n)) fehler.push(`${wo}: in_bestimmungen_von nennt unbekannte GOZ-Nummer ${n}`);
}
if (daten['gebuehren.jsonl'] && gozNummern.size !== GOZ_ANZAHL) fehler.push(`gebuehren.jsonl: ${gozNummern.size} GOZ-Nummern statt ${GOZ_ANZAHL}`);

// 4c. Säule "Gutachten und Konter"
const istListe = (x) => Array.isArray(x);
const geTypen = new Set();
for (const e of daten['gutachten_einwaende.jsonl'] ?? []) {
  const wo = `gutachten_einwaende.jsonl (${e.id})`;
  if (e.art !== 'gutachten_einwand') fehler.push(`${wo}: art muss "gutachten_einwand" sein`);
  if (!GE_BEREICH.has(e.bereich)) fehler.push(`${wo}: bereich "${e.bereich}" unzulässig`);
  if (!String(e.teilbereich ?? '').trim()) fehler.push(`${wo}: teilbereich fehlt`);
  if (!istListe(e.kostentraeger) || !e.kostentraeger.length || e.kostentraeger.some(k => !GE_KOSTENTRAEGER.has(k))) fehler.push(`${wo}: kostentraeger unzulässig`);
  if (!GE_EMPFEHLUNG.has(e.empfehlung)) fehler.push(`${wo}: empfehlung "${e.empfehlung}" unzulässig`);
  if (!GE_WER.has(e.wer_handelt)) fehler.push(`${wo}: wer_handelt muss "Praxis" oder "Patient" sein`);
  for (const f of ['einwand_typ', 'typische_formulierung_gutachter', 'wann_berechtigt', 'verfahrensweg']) if (!String(e[f] ?? '').trim()) fehler.push(`${wo}: ${f} fehlt`);
  if (geTypen.has(e.einwand_typ)) fehler.push(`${wo}: einwand_typ doppelt`);
  geTypen.add(e.einwand_typ);
  if (!istListe(e.gegenargumente) || !e.gegenargumente.length) fehler.push(`${wo}: gegenargumente fehlen`);
  for (const g of e.gegenargumente ?? []) if (!String(g.argument ?? '').trim() || !istListe(g.belege) || !g.belege.length) fehler.push(`${wo}: gegenargument ohne argument/belege`);
  for (const f of ['recht_ids', 'urteil_ids', 'leitlinie_ids', 'gutachter_aenderung_ids', 'textbaustein_ids']) if (!istListe(e[f])) fehler.push(`${wo}: ${f} keine Liste`);
  for (const id of e.gutachter_aenderung_ids ?? []) if (!String(id).startsWith('GA-')) fehler.push(`${wo}: gutachter_aenderung_ids enthält ${id}`);
  // Rückverweise müssen stimmen
  const ziele = new Set([...['recht_ids', 'urteil_ids', 'leitlinie_ids', 'einwand_ids', 'textbaustein_ids', 'gutachter_aenderung_ids'].flatMap(k => e[k] ?? []), ...(e.gegenargumente ?? []).flatMap(g => g.belege ?? [])]);
  for (const z of ziele) { const t = alle.get(z)?.e; if (t && !(t.gutachten_einwand_ids ?? []).includes(e.id)) fehler.push(`${wo}: Rückverweis fehlt in ${z} (gutachten_einwand_ids)`); }
}
function verboteneZiele(obj, pfad, out) {
  if (Array.isArray(obj)) obj.forEach((x, i) => verboteneZiele(x, `${pfad}[${i}]`, out));
  else if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) {
    if (GA_VERBOTEN.has(k.toLowerCase())) out.push(`${pfad}.${k}`);
    if ((k === 'feld' || k === 'name') && typeof v === 'string') {
      const ziel = v.replace(/\{[^}]*\}/g, '').split('.').pop().toLowerCase();
      if (GA_VERBOTEN.has(ziel)) out.push(`${pfad}.${k}="${v}"`);
    }
    verboteneZiele(v, `${pfad}.${k}`, out);
  }
}
for (const e of daten['gutachter_aenderungen.jsonl'] ?? []) {
  const wo = `gutachter_aenderungen.jsonl (${e.id})`;
  if (!['gutachter_aenderung', 'gutachter_ablauf'].includes(e.art)) fehler.push(`${wo}: art unzulässig`);
  if (!GA_BEREICH.has(e.bereich)) fehler.push(`${wo}: bereich "${e.bereich}" unzulässig`);
  if (e.status !== 'entwurf') fehler.push(`${wo}: status muss "entwurf" sein`);
  if (!String(e.auflage_typ ?? '').trim() || !String(e.folgen ?? '').trim()) fehler.push(`${wo}: auflage_typ/folgen fehlt`);
  if (!istListe(e.ausloeser) || !e.ausloeser.length) fehler.push(`${wo}: ausloeser fehlt`);
  for (const f of ['parameter', 'vorbedingung']) if (!e[f] || typeof e[f] !== 'object' || Array.isArray(e[f])) fehler.push(`${wo}: ${f} ist kein Objekt`);
  if (!istListe(e.rueckfrage_wenn)) fehler.push(`${wo}: rueckfrage_wenn keine Liste`);
  if (!istListe(e.beleg_ids) || !e.beleg_ids.length) fehler.push(`${wo}: beleg_ids fehlen`);
  if (!istListe(e.operationen) || !e.operationen.length) { fehler.push(`${wo}: operationen fehlen`); continue; }
  e.operationen.forEach((o, i) => {
    const ow = `${wo} operationen[${i}]`;
    if (!o || typeof o.op !== 'string' || !o.op.trim()) { fehler.push(`${ow}: Feld "op" fehlt`); return; }
    if (!GA_OP_KISCHRITT.has(o.op) && !GA_OP_NEU.has(o.op)) fehler.push(`${ow}: op "${o.op}" unbekannt`);
    if (!GA_OP_KISCHRITT.has(o.op) && o.neu !== true) fehler.push(`${ow}: op "${o.op}" gibt es in KiSchritt nicht – "neu": true fehlt`);
    if (o.op === 'zahn') {
      if (!String(o.zahn ?? '').trim()) fehler.push(`${ow}: zahn fehlt`);
      if (!o.felder || typeof o.felder !== 'object') fehler.push(`${ow}: felder fehlt`);
      for (const k of Object.keys(o.felder ?? {})) if (!GA_ZAHN_FELDER.has(k)) fehler.push(`${ow}: Zahnfeld "${k}" unzulässig (Zeile R setzt nur die Engine)`);
    }
    const verb = [];
    verboteneZiele(o, '', verb);
    for (const v of verb) fehler.push(`${ow}: schreibt Zeile R bzw. Festzuschuss direkt (${v})`);
  });
  const aendert = e.operationen.some(o => GA_PLANAENDERND.has(o.op) || (o.op === 'schalter' && !['bonus', 'bemerkung'].includes(o.name)));
  if (e.bereich === 'ZE' && aendert && !(e.rueckfrage_wenn ?? []).some(r => /befundFehler/.test(r))) fehler.push(`${wo}: ZE-Planänderung ohne Rückfrage bei befundFehler`);
}
for (const e of daten['leitlinien.jsonl'] ?? []) {
  const wo = `leitlinien.jsonl (${e.id})`;
  if (!/^\d{3}-\d{3}$/.test(e.register_nr ?? '')) fehler.push(`${wo}: register_nr nicht im Format 000-000`);
  else if (e.id !== `L-AWMF-${e.register_nr}`) fehler.push(`${wo}: id passt nicht zu register_nr`);
  for (const f of ['klasse', 'stand', 'gueltig_bis']) if (!String(e[f] ?? '').trim()) fehler.push(`${wo}: ${f} fehlt`);
}

// 5. Verweise
function sammleVerweise(obj, pfad, out) {
  if (Array.isArray(obj)) obj.forEach((x, i) => sammleVerweise(x, `${pfad}[${i}]`, out));
  else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (VERWEISFELDER.includes(k) && Array.isArray(v)) v.forEach(id => out.push([`${pfad}.${k}`, id]));
      else sammleVerweise(v, `${pfad}.${k}`, out);
    }
  }
}
for (const [datei, arr] of Object.entries(daten)) for (const e of arr) {
  const refs = [];
  sammleVerweise(e, '', refs);
  for (const [feld, id] of refs) {
    if (typeof id !== 'string') fehler.push(`${datei} (${e.id}): Verweis in ${feld} ist kein Text`);
    else if (!alle.has(id)) fehler.push(`${datei} (${e.id}): Verweis ${id} in ${feld} existiert nicht`);
  }
}

// 6. Aktenzeichen in Textbausteinen und Einwänden müssen in urteile.jsonl stehen
const norm = s => s.replace(/\s+/g, ' ').trim();
const bekannteAz = [];
for (const u of daten['urteile.jsonl'] ?? []) {
  bekannteAz.push(norm(u.aktenzeichen));
  for (const v of u.vorinstanzen ?? []) bekannteAz.push(norm(v.aktenzeichen));
}
const MUSTER = [
  /\b[BLS]\s+\d{1,3}\s+[A-Z]{1,2}\s+\d{1,5}\/\d{2}(?:\s+[A-Z]{1,2}\b)?/g,       // BSG/LSG/SG: B 6 KA 15/16 R, L 5 KR 324/22
  /\b[MB]\s+\d{1,2}\s+K\s+\d{2}\.\d{1,4}\b/g,                                   // VG Bayern: M 17 K 22.3470
  /(?:\b[IVX]+-)?\b(?:[IVX]+|\d{1,3}[a-z]?)\s+[A-Z]{1,2}[a-z]?\s+\d{1,5}\/\d{2}\b/g, // IV ZR 278/01, 3 S 2/21, I-13 U 19/24
  /\b\d{1,2}\s+[A-Z]{1,2}\s+\d{1,3}\.\d{2,4}\b/g,                                // BVerwG/VGH: 2 C 10.92, 14 BV 15.527
];
function texte(obj, out = []) {
  if (typeof obj === 'string') out.push(obj);
  else if (Array.isArray(obj)) obj.forEach(x => texte(x, out));
  else if (obj && typeof obj === 'object') Object.values(obj).forEach(x => texte(x, out));
  return out;
}
for (const datei of ['textbausteine.jsonl', 'einwaende.jsonl', 'gutachten_einwaende.jsonl']) for (const e of daten[datei] ?? []) {
  for (let t of texte(e)) {
    for (const re of MUSTER) {
      t = t.replace(re, treffer => {
        const az = norm(treffer);
        if (!bekannteAz.some(b => b === az || b.startsWith(az))) fehler.push(`${datei} (${e.id}): Aktenzeichen "${az}" nicht in urteile.jsonl`);
        return ' '.repeat(treffer.length);
      });
    }
  }
}

// Ausgabe
console.log('CheckR-Wissensbasis – Prüfung');
for (const datei of Object.keys(PRAEFIX)) console.log(`  ${datei.padEnd(26)} ${String((daten[datei] ?? []).length).padStart(4)} Einträge`);
console.log(`  ${'gesamt'.padEnd(26)} ${String(alle.size).padStart(4)} ids`);
const s = {};
for (const { e } of alle.values()) s[e.sicherheit] = (s[e.sicherheit] ?? 0) + 1;
console.log('  sicherheit:', JSON.stringify(s));
for (const w of warnungen) console.log('WARNUNG:', w);
if (fehler.length) {
  for (const f of fehler) console.error('FEHLER:', f);
  console.error(`${fehler.length} Fehler.`);
  process.exit(1);
}
console.log('OK – keine Fehler.');
