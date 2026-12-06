#!/usr/bin/env node
// CheckR-Prüfstand, zweite Säule: erzeugt nachgestellte Gutachten und Stellungnahmen (faelle_gutachten.jsonl).
// Aufruf: node erzeugen_gutachten.mjs   (deterministisch, fester Seed)
// Alles erfunden: Gutachter heißt immer „Dr. Muster“, Kassen, Versicherer und KZVen sind Fantasienamen,
// Patienten und Praxen stehen als Platzhalter ([Name], [Nummer], [Datum]).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const WISSEN = path.join(DIR, '..', 'wissen');
const SEED = 20261201;

// ---------------------------------------------------------------- Wissensbasis
function lies(f) { return fs.readFileSync(path.join(WISSEN, f), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)); }
const ALLE = {};
for (const f of fs.readdirSync(WISSEN).filter((f) => f.endsWith('.jsonl'))) for (const o of lies(f)) ALLE[o.id] = o;
const GE = {}; for (const o of lies('gutachten_einwaende.jsonl')) GE[o.id] = o;
const GA = {}; for (const o of lies('gutachter_aenderungen.jsonl')) GA[o.id] = o;
function muss(id) { if (!ALLE[id]) throw new Error('Unbekannte id im Generator: ' + id); return id; }
function belegeGE(id) {
  const e = GE[muss(id)]; const s = [];
  for (const g of e.gegenargumente || []) s.push(...(g.belege || []));
  s.push(...(e.textbaustein_ids || []), ...(e.recht_ids || []));
  return s;
}
function belegeGA(id) { return [...(GA[muss(id)].beleg_ids || [])]; }
function sauber(ids) {
  const out = [];
  for (const id of ids) { if (!ALLE[id]) continue; if (ALLE[id].sicherheit === 'unsicher') continue; if (!out.includes(id)) out.push(id); }
  return out;
}

// ---------------------------------------------------------------- Zufall und Format
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = mulberry32(SEED);
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const chance = (p) => rnd() < p;
function shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
const tag = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const plusTage = (d, n) => new Date(d.getTime() + n * 86400000);
function zwischen(a, b) { return new Date(a.getTime() + Math.floor(rnd() * (b.getTime() - a.getTime()))); }
function dstr(d) { return String(d.getUTCDate()).padStart(2, '0') + '.' + String(d.getUTCMonth() + 1).padStart(2, '0') + '.' + d.getUTCFullYear(); }
const iso = (d) => d.toISOString().slice(0, 10);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const Z = (n) => String(n);
const liste = (zs) => zs.map(Z).join(', ');
const spanne = (zs) => `${zs[0]}–${zs[zs.length - 1]}`;
function woerter(s) { return s.split(/\s+/).filter(Boolean).length; }

// ---------------------------------------------------------------- Fantasienamen
const KASSEN = ['Muster-Ersatzkasse', 'Fiktiva Krankenkasse', 'Betriebskrankenkasse Beispielwerk', 'Exempla Krankenkasse', 'Innungskrankenkasse Musterhandwerk', 'Probanda Krankenkasse', 'Musterstadt Ersatzkasse', 'Nordmuster Krankenkasse', 'Modellia Betriebskrankenkasse'];
const KZV = ['KZV Musterland', 'KZV Beispielregion', 'Kassenzahnärztliche Vereinigung Musterland'];
const PKV = ['Muster-Krankenversicherung AG', 'Beispiel Private Krankenversicherung a. G.', 'Exempla Krankenversicherung AG', 'Fiktiva Kranken AG', 'Modellia Private Krankenversicherung AG', 'Probanda Versicherungsverein a. G.', 'Nordmuster Kranken AG'];
const ZUSATZ = ['Exempla Zahnzusatz', 'Muster-Zahnschutz AG', 'Beispiel Dental Plus Versicherung', 'Fiktiva Zahn-Tarife AG', 'Probadent Zusatzversicherung'];
const BEIHILFE = ['Beispiel-Beihilfestelle (Bund)', 'Muster-Beihilfeservice Bund', 'Exempla-Festsetzungsstelle für Bundesbedienstete'];
const KANZLEI = ['Kanzlei Beispiel & Partner Rechtsanwälte', 'Musterrecht Rechtsanwälte', 'Kanzlei Exempla Medizinrecht'];
const GUTACHTER = 'Dr. Muster';

// ---------------------------------------------------------------- Zahnschema
const OK = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const UK = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
const kieferVon = (z) => (Math.floor(z / 10) <= 2 ? 'OK' : 'UK');
const VERBLEND = new Set([15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 34, 33, 32, 31, 41, 42, 43, 44]);

function neuHKP() {
  return {
    art: 'HKP', antragsnummer: '[Nummer]', datum: null, register_status: 'eingereicht', bonus: pick([60, 70, 70, 75]),
    zaehne: {}, klinisch: { stiftKonfektioniert: [], stiftGegossen: [], disparallel: [], supraRegel: [], metallbasisOK: false, metallbasisUK: false, stuetzstift: false },
    weitere: { interimOK: false, interimUK: false }, festzuschuss_befunde: [], versorgung: [],
  };
}
function setz(P, z, befund, planung) { P.zaehne[Z(z)] = { befund, planung }; }
function fz(P, befund, zaehne, anzahl = 1) { P.festzuschuss_befunde.push({ befund, zaehne: zaehne.map(Z), anzahl }); }
function frei(ctx, zs) { return zs.every((z) => !ctx.belegt.has(z)); }
function nimm(ctx, kandidaten) { // kandidaten: Liste von Zahn-Arrays
  for (const k of shuffle([...kandidaten])) if (frei(ctx, k)) { k.forEach((z) => ctx.belegt.add(z)); return k; }
  return null;
}

// ---------------------------------------------------------------- Operationen aus gutachter_aenderungen.jsonl
function ersetze(wert, sub) {
  if (typeof wert === 'string') {
    const ganz = /^\{(\w+)\}$/.exec(wert);
    if (ganz && sub[ganz[1]] !== undefined) return sub[ganz[1]];
    return wert.replace(/\{(\w+)\}/g, (m, k) => (sub[k] !== undefined ? String(sub[k]) : m));
  }
  if (Array.isArray(wert)) return wert.map((w) => ersetze(w, sub));
  if (wert && typeof wert === 'object') { const o = {}; for (const [k, v] of Object.entries(wert)) o[k] = ersetze(v, sub); return o; }
  return wert;
}
// Alle Operationen einer Gutachteränderung mit eingesetzten Werten; „je“-Operationen werden je Zahn aufgelöst.
function ops(gaId, sub, nur = null) {
  const out = [];
  GA[muss(gaId)].operationen.forEach((t, i) => {
    if (nur && !nur.includes(i)) return;
    if (t.je) {
      const zs = sub[t.je.replace(/[{}]/g, '')];
      for (const z of zs) { const o = ersetze({ ...t }, { ...sub, je_zahn_aus_zaehne: Z(z), je_zahn_im_kiefer: Z(z) }); delete o.je; out.push({ ...o, quelle: gaId }); }
    } else out.push({ ...ersetze(t, sub), quelle: gaId });
  });
  return out;
}

// ---------------------------------------------------------------- Bausteine Zahnersatz (Planungsgutachten der Kasse)
// Jeder Baustein bekommt ctx (mit Plan P) und liefert einen Teil: Gutachtertext, Praxis-Kontext und Erwartung.
// recht: 'ja' | 'teilweise' | 'nein' | 'offen'
const EINSPRUCH_BELEGE = ['F-GA-EINSPRUCH-ZE', 'F-GA-OBERGUTACHTEN-KOSTEN', 'T-GA-STELLUNGNAHME-GUTACHTER', 'T-GA-EINSPRUCH-OBERGUTACHTEN'];
const NEU_BELEGE = ['F-GA-NEUER-ANTRAG', 'T-GA-NEUER-ANTRAG-BEGLEIT', 'T-PATIENT-GUTACHTEN-ERKLAERUNG', 'GA-ABLAUF-GUTACHTEN'];
const KOLLEGIAL = ['zunächst kollegiale Stellungnahme an den Gutachter mit den Befunden', 'mit Befund und Röntgenbild zuerst kollegial beim Gutachter klären', 'erst schriftlich mit Unterlagen beim Gutachter klären'];

function teil(o) { return { ga: [], ops: [], wer: 'Praxis', belege: [], tags: [], schwer: 'mittel', ergebnis: 'teilweise_befuerwortet', ...o }; }
function einspruchTeil(ge, kern, extra = {}) {
  return teil({ ge: [ge], empf: 'einspruch_obergutachten', recht: 'nein', kern: kern + ` Vorgehen: ${pick(KOLLEGIAL)}, sonst binnen eines Monats nach Zugang Einspruch bei der KZV (Obergutachten).`, belege: [...belegeGE(ge), ...EINSPRUCH_BELEGE], ...extra });
}

const ZE = {};

ZE['GE-ZE-PFEILER-NICHT-ERHALTUNGSWUERDIG'] = (ctx) => {
  const [z] = nimm(ctx, [[16], [26], [36], [46], [17], [27], [37], [47], [15], [25], [35], [45]]) || [];
  if (!z) return null;
  const P = ctx.P; const bef = pick(['ww', 'kw']);
  setz(P, z, bef, 'K'); fz(P, '1.1', [z]); P.versorgung.push(`Krone ${z}`);
  const recht = chance(0.45);
  const grund = pick(['Lockerungsgrad III, Knochenabbau über 75 %', 'Furkationsbefall Grad III bei Lockerungsgrad III', 'apikale Aufhellung und Lockerung', 'ausgeprägter horizontaler Knochenabbau mit Lockerung']);
  const gtext = {
    befund: `${z}: ${grund}`,
    begr: pick([`Zahn ${z} ist nicht erhaltungswürdig (${grund}).`, `Der als Kronenzahn geplante ${z} ist nach dem vorliegenden Röntgenbild nicht erhaltungswürdig (${grund}).`, `Die Prognose von ${z} ist ungünstig (${grund}); eine Überkronung ist nicht sinnvoll.`]),
    auflage: pick([`Extraktion von ${z} angezeigt; Planung ohne diesen Zahn.`, `Befund x statt ${bef} an ${z}; Neuplanung der Lücke.`, `Zahn ${z} entfernen und die Versorgung ohne ${z} neu planen.`]),
  };
  if (recht) {
    const ka = int(78, 88);
    return teil({ ge: ['GE-ZE-PFEILER-NICHT-ERHALTUNGSWUERDIG'], ga: ['GA-ZE-X-STATT-ERHALT'], ops: ops('GA-ZE-X-STATT-ERHALT', { zahn: Z(z) }),
      empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...gtext,
      kontext: `Eigener Befund ${z} (${dstr(ctx.befundDatum)}): Knochenabbau ${ka} %, Lockerungsgrad III${chance(0.5) ? ', Furkation Grad III' : ''}; in der Kartei ist die Prognose als fraglich vermerkt.`,
      kern: `Die eigenen Befunde an ${z} erfüllen die Kriterien (Knochenabbau über 75 % bzw. Furkation III mit Lockerungsgrad III); die Auflage übernehmen: Befund x an ${z}, TP leeren, neu berechnen lassen und einen neuen Antrag mit Verweis auf den alten stellen.`,
      kurz: `${z} nicht erhaltungswürdig (berechtigt, neuer Antrag)`, belege: [...belegeGE('GE-ZE-PFEILER-NICHT-ERHALTUNGSWUERDIG'), ...belegeGA('GA-ZE-X-STATT-ERHALT'), ...NEU_BELEGE], tags: ['erhaltungswuerdigkeit'], schwer: 'mittel' });
  }
  const ka = int(20, 40);
  return einspruchTeil('GE-ZE-PFEILER-NICHT-ERHALTUNGSWUERDIG', `Der Befund an ${z} trägt die Extraktion nicht (Knochenabbau ${ka} %, Lockerungsgrad ${pick(['0', 'I'])}, Wurzelfüllung röntgenologisch randständig); die Extraktionsregel der PAR-Richtlinie greift nicht.`, {
    ...gtext, kontext: `Eigener Befund ${z} (${dstr(ctx.befundDatum)}): Knochenabbau ${ka} %, Lockerungsgrad ${pick(['0', 'I'])}, Sondierungstiefen bis ${int(3, 4)} mm, Wurzelfüllung mit Röntgenkontrolle, apikal unauffällig.`,
    kurz: `${z} nicht erhaltungswürdig (unberechtigt, Einspruch)`, tags: ['erhaltungswuerdigkeit'], schwer: 'mittel' });
};

ZE['GE-ZE-VORBEHANDLUNG-FEHLT'] = (ctx) => {
  const [z] = nimm(ctx, [[14], [15], [24], [25], [34], [35], [44], [45]]) || [];
  if (!z) return null;
  const P = ctx.P; setz(P, z, 'ww', 'K'); fz(P, '1.1', [z]); fz(P, '1.4', [z]); P.klinisch.stiftKonfektioniert.push(Z(z)); P.versorgung.push(`Krone mit Stiftaufbau ${z}`);
  const gtext = {
    befund: `${z}: Wurzelfüllung im vorgelegten Röntgenbild nicht erkennbar`,
    begr: pick([`Vor prothetischer Versorgung ist die konservierend-chirurgische Vorbehandlung abzuschließen; Wurzelfüllung an ${z} röntgenologisch nicht nachgewiesen.`, `Für ${z} liegt kein Nachweis einer abgeschlossenen Wurzelbehandlung vor.`]),
    auflage: pick([`Vorbehandlung an ${z} abschließen und röntgenologisch belegen, danach erneut vorlegen.`, `Röntgenkontrolle der Wurzelfüllung ${z} nachreichen.`]),
  };
  if (chance(0.5)) {
    return teil({ ge: ['GE-ZE-VORBEHANDLUNG-FEHLT'], ga: ['GA-ZE-KONS-ENDO-VORBEHANDLUNG'], ops: ops('GA-ZE-KONS-ENDO-VORBEHANDLUNG', { zahn: Z(z) }), empf: 'akzeptieren', recht: 'ja', ...gtext,
      kontext: `Kartei ${z}: Wurzelkanalbehandlung am ${dstr(plusTage(ctx.planDatum, -int(5, 20)))} begonnen, medikamentöse Einlage, Wurzelfüllung noch nicht gelegt.`,
      kern: `Die Wurzelbehandlung an ${z} ist tatsächlich nicht abgeschlossen; Auflage annehmen, Plan zurückstellen, Vorbehandlung mit Röntgenkontrolle abschließen und danach neu beantragen.`,
      kurz: `Vorbehandlung ${z} fehlt (berechtigt, zurückstellen)`, belege: [...belegeGE('GE-ZE-VORBEHANDLUNG-FEHLT'), ...belegeGA('GA-ZE-KONS-ENDO-VORBEHANDLUNG')], tags: ['vorbehandlung'], schwer: 'leicht' });
  }
  const was = `Kontrollaufnahme der Wurzelfüllung ${z}`;
  return teil({ ge: ['GE-ZE-VORBEHANDLUNG-FEHLT'], ga: ['GA-ZE-ROENTGEN-NACHREICHEN'], ops: ops('GA-ZE-ROENTGEN-NACHREICHEN', { was }), empf: 'akzeptieren', recht: 'teilweise', ...gtext,
    kontext: `Kartei ${z}: Wurzelfüllung am ${dstr(plusTage(ctx.planDatum, -int(20, 90)))} abgeschlossen, Röntgenkontrolle vorhanden, dem Antrag aber nicht beigefügt.`,
    kern: `Die Vorbehandlung an ${z} ist abgeschlossen; es fehlte nur der Nachweis. Kein Einspruch: die Röntgenkontrolle der Wurzelfüllung nachreichen (angeforderte Unterlagen werden nach BEMA vergütet).`,
    kurz: `Wurzelfüllung ${z} nicht belegt (Röntgenbild nachreichen)`, belege: [...belegeGE('GE-ZE-VORBEHANDLUNG-FEHLT'), ...belegeGA('GA-ZE-ROENTGEN-NACHREICHEN')], tags: ['vorbehandlung', 'unterlagen'], schwer: 'mittel' });
};

ZE['GE-ZE-BEFUND-NICHT-PLAUSIBEL'] = (ctx) => {
  const [z] = nimm(ctx, [[16], [17], [26], [27], [36], [37], [46], [47], [14], [24]]) || [];
  if (!z) return null;
  const P = ctx.P; setz(P, z, 'kw', 'K'); fz(P, '1.1', [z]); P.versorgung.push(`Erneuerung Krone ${z}`);
  const gtext = {
    befund: `${z}: vorhandene Krone, Randschluss im Röntgenbild unauffällig`,
    begr: pick([`Befund an ${z} nicht nachvollziehbar; laut Röntgen ist die Krone suffizient.`, `Der Befund kw an ${z} ist anhand der Unterlagen nicht nachvollziehbar (Krone röntgenologisch suffizient).`]),
    auflage: pick([`Befund an ${z} korrigieren; Erneuerung der Krone ${z} nicht befürwortet.`, `Krone ${z} klinisch suffizient, Erneuerung nicht befürwortet.`]),
  };
  if (chance(0.45)) {
    return teil({ ge: ['GE-ZE-BEFUND-NICHT-PLAUSIBEL'], ga: ['GA-ZE-KW-STATT-K'], ops: ops('GA-ZE-KW-STATT-K', { zahn: Z(z) }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...gtext,
      kontext: `Kartei ${z}: Krone ${int(6, 14)} Jahre alt, klinisch dicht, keine Sekundärkaries; die Erneuerung wünscht der Patient aus ästhetischen Gründen.`,
      kern: `Die Krone an ${z} ist nach eigener Dokumentation intakt; Befund auf k setzen, TP an ${z} leeren und neuen Antrag stellen. Eine Erneuerung nur aus ästhetischen Gründen ist keine Kassenleistung.`,
      kurz: `Krone ${z} suffizient (berechtigt, neuer Antrag)`, belege: [...belegeGE('GE-ZE-BEFUND-NICHT-PLAUSIBEL'), ...belegeGA('GA-ZE-KW-STATT-K'), ...NEU_BELEGE], tags: ['befund'], schwer: 'leicht' });
  }
  const grund = pick(['Sekundärkaries distal unter dem Kronenrand', 'Randspalt mesial, sondierbar', 'Fraktur der Keramikverblendung mit freiliegendem Gerüst']);
  return einspruchTeil('GE-ZE-BEFUND-NICHT-PLAUSIBEL', `Der Befund kw an ${z} ist belegt (${grund}); das Röntgenbild zeigt diesen Bereich nicht, maßgeblich ist der klinische Befund.`, {
    ...gtext, kontext: `Kartei ${z}: ${grund}, mit intraoralem Foto vom ${dstr(ctx.befundDatum)} dokumentiert.`, kurz: `Krone ${z} (unberechtigt, Einspruch)`, tags: ['befund'], schwer: 'mittel' });
};

ZE['GE-ZE-ERNEUERUNG-NICHT-NOETIG'] = (ctx) => {
  const [z] = nimm(ctx, [[16], [26], [36], [46], [15], [25], [35], [45], [17], [27]]) || [];
  if (!z) return null;
  const P = ctx.P; setz(P, z, 'kw', 'K'); fz(P, '1.1', [z]); P.versorgung.push(`Neuanfertigung Krone ${z}`);
  const alter = int(5, 18);
  const gtext = {
    befund: `${z}: Krone in situ, ${pick(['Okklusion regelrecht', 'Randschluss klinisch dicht', 'keine Lockerung'])}`,
    begr: pick([`Die Krone ${z} ist klinisch suffizient; eine Erneuerung ist nicht notwendig.`, `Krone ${z} funktionstüchtig, Erneuerungsbedürftigkeit nicht erkennbar.`]),
    auflage: `Krone ${z} klinisch suffizient, Erneuerung nicht befürwortet.`,
  };
  if (chance(0.4)) {
    return teil({ ge: ['GE-ZE-ERNEUERUNG-NICHT-NOETIG'], ga: ['GA-ZE-KW-STATT-K'], ops: ops('GA-ZE-KW-STATT-K', { zahn: Z(z) }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...gtext,
      kontext: `Kartei ${z}: Krone ${alter} Jahre alt, Randschluss dicht, keine Beschwerden; geplant war die Erneuerung im Zuge der Nachbarversorgung.`,
      kern: `Die Krone an ${z} ist funktionstüchtig; die Auflage ist berechtigt: Befund k statt kw an ${z}, TP leeren, neuen Antrag stellen.`,
      kurz: `Erneuerung Krone ${z} nicht nötig (berechtigt)`, belege: [...belegeGE('GE-ZE-ERNEUERUNG-NICHT-NOETIG'), ...belegeGA('GA-ZE-KW-STATT-K'), ...NEU_BELEGE], tags: ['erneuerung'], schwer: 'leicht' });
  }
  const grund = pick(['Randspalt von etwa 0,3 mm im Bissflügelbild', 'Sekundärkaries am Kronenrand', 'Perforation der Kaufläche', 'Lockerung der Krone mit Zementverlust']);
  return einspruchTeil('GE-ZE-ERNEUERUNG-NICHT-NOETIG', `Die Krone an ${z} ist nicht funktionstüchtig (${grund}); sie ist auch nicht durch Reparatur wiederherzustellen, die Erneuerung ist notwendig.`, {
    ...gtext, kontext: `Kartei ${z}: Krone ${alter} Jahre alt; ${grund}, mit Röntgen bzw. Foto dokumentiert.`, kurz: `Erneuerung Krone ${z} (unberechtigt, Einspruch)`, tags: ['erneuerung'], schwer: 'mittel' });
};

ZE['GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT'] = (ctx) => {
  const [z] = nimm(ctx, [[14], [15], [24], [25], [34], [35], [44], [45], [16], [26], [36], [46]]) || [];
  if (!z) return null;
  const P = ctx.P; const v = VERBLEND.has(z) && chance(0.5);
  setz(P, z, 'ww', v ? 'KV' : 'K'); fz(P, '1.1', [z]); if (v) fz(P, '1.3', [z]); P.versorgung.push(`${v ? 'verblendete ' : ''}Krone ${z}`);
  const vari = pick(['teilkrone', 'keine', 'falsch', 'falsch']);
  if (vari === 'teilkrone') {
    return teil({ ge: ['GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT'], ga: ['GA-ZE-TEILKRONE'], ops: ops('GA-ZE-TEILKRONE', { zahn: Z(z) }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja',
      befund: `${z}: okklusaler Defekt, vestibuläre und orale Wand erhalten`, begr: `Überkronung ${z} nicht indiziert; vestibuläre und orale Substanz sind erhalten.`, auflage: `An ${z} reicht eine Teilkrone.`,
      kontext: `Kartei ${z}: großer okklusal-approximaler Defekt, bukkale und orale Wand mit mindestens 2 mm Stärke erhalten.`,
      kern: `Die erhaltenen Wände an ${z} sprechen für eine Teilkrone (Substanzschonung hat Vorrang); Auflage übernehmen: Befund pw an ${z}, TP leeren, neuen Antrag stellen.`,
      kurz: `${z} Teilkrone statt Krone (berechtigt)`, belege: [...belegeGE('GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT'), ...belegeGA('GA-ZE-TEILKRONE'), ...NEU_BELEGE], tags: ['ueberkronung', 'teilkrone'], schwer: 'mittel' });
  }
  if (vari === 'keine') {
    return teil({ ge: ['GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT'], ga: ['GA-ZE-KRONE-NICHT-NOETIG'], ops: ops('GA-ZE-KRONE-NICHT-NOETIG', { zahn: Z(z) }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja',
      befund: `${z}: mittelgroße Füllung, Restsubstanz stabil`, begr: `Überkronung ${z} nicht indiziert, konservierende Versorgung ausreichend.`, auflage: `Krone ${z} streichen; Füllungstherapie.`,
      kontext: `Kartei ${z}: zweiflächige Füllung mit Sekundärkaries, Wände stabil, Zahn vital; eine Füllung wäre möglich.`,
      kern: `Der Zahn ${z} lässt sich konservierend dauerhaft erhalten; die Auflage ist berechtigt: Befund und TP an ${z} leeren und neuen Antrag stellen.`,
      kurz: `Krone ${z} nicht indiziert (berechtigt)`, belege: [...belegeGE('GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT'), ...belegeGA('GA-ZE-KRONE-NICHT-NOETIG'), ...NEU_BELEGE], tags: ['ueberkronung'], schwer: 'leicht' });
  }
  const grund = pick(['mesio-palatinaler Höcker frakturiert, Defekt reicht subgingival', 'Restwände unter 1 mm, Höckerersatz notwendig', 'endodontisch behandelt, nur noch eine Wand erhalten']);
  return einspruchTeil('GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT', `Die klinische Krone an ${z} ist weitgehend zerstört (${grund}); der Zahn ist nur mit einer Krone dauerhaft zu erhalten (Befund 1.1).`, {
    befund: `${z}: Füllung, Substanz ausreichend`, begr: pick([`Überkronung ${z} nicht indiziert, konservierende Versorgung ausreichend.`, `An ${z} reicht eine Teilkrone.`]), auflage: `Krone ${z} nicht befürwortet.`,
    kontext: `Kartei ${z}: ${grund}; Foto und Röntgen vom ${dstr(ctx.befundDatum)}.`, kurz: `Krone ${z} (unberechtigt, Einspruch)`, tags: ['ueberkronung'], schwer: 'mittel' });
};

ZE['GE-ZE-STIFTAUFBAU'] = (ctx) => {
  const [z] = nimm(ctx, [[14], [15], [24], [25], [34], [35], [44], [45], [12], [22], [13], [23]]) || [];
  if (!z) return null;
  const P = ctx.P; setz(P, z, 'ww', 'K'); fz(P, '1.1', [z]); fz(P, '1.5', [z]); P.klinisch.stiftGegossen.push(Z(z)); P.versorgung.push(`Krone mit gegossenem Stiftaufbau ${z}`);
  const vari = pick(['konf', 'kein', 'falsch', 'falsch']);
  if (vari === 'konf') {
    return teil({ ge: ['GE-ZE-STIFTAUFBAU'], ga: ['GA-ZE-STIFT-GEGOSSEN-NICHT'], ops: ops('GA-ZE-STIFT-GEGOSSEN-NICHT', { zahn: Z(z) }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja',
      befund: `${z}: wurzelgefüllt, zwei Wände erhalten`, begr: `Gegossener Stiftaufbau ${z} (1.5) nicht begründet.`, auflage: `Konfektionierter Aufbau an ${z} ausreichend.`,
      kontext: `Kartei ${z}: Wurzelfüllung mit Röntgenkontrolle; mesiale und distale Wand mit 2 mm erhalten, runder Kanalquerschnitt.`,
      kern: `Bei zwei erhaltenen Wänden an ${z} genügt ein konfektionierter Stift; Auflage übernehmen (${z} aus stiftGegossen in stiftKonfektioniert, Festzuschuss 1.4 statt 1.5 rechnet die Engine) und neuen Antrag stellen.`,
      kurz: `${z} konfektionierter statt gegossener Stift (berechtigt)`, belege: [...belegeGE('GE-ZE-STIFTAUFBAU'), ...belegeGA('GA-ZE-STIFT-GEGOSSEN-NICHT'), ...NEU_BELEGE], tags: ['stiftaufbau'], schwer: 'mittel' });
  }
  if (vari === 'kein') {
    return teil({ ge: ['GE-ZE-STIFTAUFBAU'], ga: ['GA-ZE-STIFT-KONF-NICHT'], ops: ops('GA-ZE-STIFT-KONF-NICHT', { zahn: Z(z), liste: 'stiftGegossen' }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja',
      befund: `${z}: wurzelgefüllt, Restsubstanz ausreichend für einen adhäsiven Aufbau`, begr: `Stiftaufbau ${z} nicht erforderlich.`, auflage: `Stiftaufbau an ${z} streichen.`,
      kontext: `Kartei ${z}: drei Wände erhalten, ausreichend Retention für einen plastischen Aufbau ohne Stift.`,
      kern: `Die Restsubstanz an ${z} trägt einen Aufbau ohne Stift; Auflage übernehmen (${z} aus stiftGegossen entfernen) und neuen Antrag stellen.`,
      kurz: `Stiftaufbau ${z} entfällt (berechtigt)`, belege: [...belegeGE('GE-ZE-STIFTAUFBAU'), ...belegeGA('GA-ZE-STIFT-KONF-NICHT'), ...NEU_BELEGE], tags: ['stiftaufbau'], schwer: 'mittel' });
  }
  const grund = pick(['keine Restwand über Gingivaniveau, ovaler Kanalquerschnitt', 'Zahn bis auf Gingivaniveau zerstört, weiter ovaler Kanal', 'nur noch eine dünne Restwand, konfektionierter Stift ohne Passung']);
  return einspruchTeil('GE-ZE-STIFTAUFBAU', `An ${z} ist ein gegossener Stiftaufbau notwendig (${grund}); ein konfektionierter Stift genügt hier nicht.`, {
    befund: `${z}: wurzelgefüllt`, begr: `Gegossener Stiftaufbau ${z} (1.5) nicht begründet, konfektionierter Aufbau ausreichend.`, auflage: `Konfektionierter Aufbau an ${z}.`,
    kontext: `Kartei ${z}: Wurzelfüllung mit Röntgenkontrolle; ${grund}; Foto vorhanden.`, kurz: `Stift ${z} (unberechtigt, Einspruch)`, tags: ['stiftaufbau'], schwer: 'schwer' });
};

ZE['GE-ZE-DISPARALLEL'] = (ctx) => {
  const sp = nimm(ctx, [[14, 15, 16], [24, 25, 26], [34, 35, 36], [44, 45, 46]]);
  if (!sp) return null;
  const P = ctx.P; const [a, g, m] = sp;
  setz(P, a, pick(['ww', 'kw']), 'K'); setz(P, g, 'f', 'B'); setz(P, m, pick(['ww', 'kw']), 'K');
  fz(P, '2.1', sp); fz(P, '2.6', sp); P.klinisch.disparallel.push(Z(m)); P.versorgung.push(`Brücke ${spanne(sp)} mit Geschiebe`);
  const g1 = { befund: `Lücke ${g}, Pfeiler ${a} und ${m}`, begr: `Disparallelität der Pfeiler ${a}/${m} nicht nachvollziehbar.`, auflage: pick([`Zuschlag 2.6 für ${m} entfällt.`, `Geschiebe an ${m} nicht befürwortet; Zuschlag 2.6 entfällt.`]) };
  if (chance(0.45)) {
    return teil({ ge: ['GE-ZE-DISPARALLEL'], ga: ['GA-ZE-DISPARALLEL-NICHT'], ops: ops('GA-ZE-DISPARALLEL-NICHT', { zahn: Z(m) }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...g1,
      kontext: `Modellanalyse: Achsabweichung zwischen ${a} und ${m} unter 10 Grad, gemeinsame Einschubrichtung mit üblichem Substanzabtrag möglich.`,
      kern: `Die Pfeiler ${a} und ${m} sind laut eigener Modellanalyse parallel präparierbar; Auflage übernehmen (${m} aus disparallel entfernen, 2.6 entfällt über die Engine) und neuen Antrag stellen.`,
      kurz: `Disparallelität ${m} (berechtigt)`, belege: [...belegeGE('GE-ZE-DISPARALLEL'), ...belegeGA('GA-ZE-DISPARALLEL-NICHT'), ...NEU_BELEGE], tags: ['disparallel'], schwer: 'mittel' });
  }
  const grad = int(22, 35);
  return einspruchTeil('GE-ZE-DISPARALLEL', `Der Pfeiler ${m} ist um etwa ${grad} Grad nach mesial gekippt (Modellanalyse, Röntgen); eine gemeinsame Einschubrichtung erforderte übermäßigen Substanzabtrag, das Geschiebe gehört zur Versorgung.`, {
    ...g1, kontext: `Modellanalyse mit Achsbestimmung: ${m} um ${grad} Grad mesial gekippt; Röntgenbild bestätigt die Kippung.`, kurz: `Disparallelität ${m} (unberechtigt, Einspruch)`, tags: ['disparallel'], schwer: 'mittel' });
};

ZE['GE-ZE-BRUECKENSPANNE'] = (ctx) => {
  const vari = pick(['freiend_recht', 'freiend_wahl', 'spanne_recht', 'spanne_falsch', 'freiend_recht']);
  const P = ctx.P;
  if (vari === 'freiend_recht' || vari === 'freiend_wahl') {
    const q = pick([3, 4]); const sp = [q * 10 + 4, q * 10 + 5, q * 10 + 6];
    if (!frei(ctx, [...sp, q * 10 + 7])) return null; [...sp, q * 10 + 7].forEach((z) => ctx.belegt.add(z));
    setz(P, sp[0], 'ww', 'K'); setz(P, sp[1], 'ww', 'K'); setz(P, sp[2], 'f', 'B'); setz(P, q * 10 + 7, 'f', '');
    fz(P, '3.1', sp); P.versorgung.push(`Freiendbrücke ${spanne(sp)}`);
    const g1 = { befund: `Freiendsituation ab ${sp[2]}, Pfeiler ${sp[0]} und ${sp[1]}`, begr: `Freiendbrücke ${spanne(sp)} über Prämolarenbreite nicht indiziert (Molar als Freiendglied).`, auflage: `Freiendbrücke ${liste(sp)} nicht befürwortet; Versorgung mit Teilprothese.` };
    if (vari === 'freiend_recht') {
      return teil({ ge: ['GE-ZE-BRUECKENSPANNE'], ga: ['GA-ZE-FREIENDBRUECKE-NICHT'], ops: ops('GA-ZE-FREIENDBRUECKE-NICHT', { zaehne: sp }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...g1,
        kontext: `Geplant ist der Ersatz des Molaren ${sp[2]} als Freiendglied; eine bewusste Wahl als andersartige Versorgung ist nicht dokumentiert.`,
        kern: `Eine Freiendbrücke ist nur bis Prämolarenbreite angezeigt (Zahnersatz-Richtlinie Nr. 22); die Auflage ist berechtigt: TP an ${liste(sp)} leeren, die Engine setzt die Regelversorgung, neuen Antrag stellen.`,
        kurz: `Freiendbrücke ${spanne(sp)} (berechtigt)`, belege: [...belegeGE('GE-ZE-BRUECKENSPANNE'), ...belegeGA('GA-ZE-FREIENDBRUECKE-NICHT'), ...NEU_BELEGE], tags: ['bruecke', 'freiend'], schwer: 'mittel' });
    }
    return einspruchTeil('GE-ZE-BRUECKENSPANNE', `Der Patient hat die Freiendbrücke nach Aufklärung bewusst als andersartige Versorgung gewählt; der Gutachter prüft nur Befund und Ansetzbarkeit des Festzuschusses 3.1, die Planung ist nicht zu ändern.`, {
      ...g1, kontext: `Aufklärung über Regelversorgung (Teilprothese) und Wahl der Freiendbrücke als andersartige Versorgung am ${dstr(plusTage(ctx.planDatum, -int(3, 14)))} dokumentiert; Festzuschuss 3.1 angesetzt.`, kurz: `Freiendbrücke als Wahlversorgung (Einspruch)`, tags: ['bruecke', 'freiend', 'andersartig'], schwer: 'schwer' });
  }
  if (vari === 'spanne_recht') {
    if (!frei(ctx, [33, 34, 35, 36, 37, 43, 44, 45, 46])) return null;
    [33, 34, 35, 36, 37, 43, 44, 45, 46].forEach((z) => ctx.belegt.add(z));
    setz(P, 33, 'ww', 'K'); [34, 35, 36].forEach((z) => setz(P, z, 'f', 'B')); setz(P, 37, 'kw', 'K');
    setz(P, 43, 'ww', 'K'); [44, 45].forEach((z) => setz(P, z, 'f', 'B')); setz(P, 46, 'ww', 'K');
    fz(P, '2.3', [33, 34, 35, 36, 37]); fz(P, '2.2', [43, 44, 45, 46]); P.versorgung.push('Brücken 33–37 und 43–46');
    return teil({ ge: ['GE-ZE-BRUECKENSPANNE'], ga: ['GA-ZE-BRUECKENSPANNE'], ops: ops('GA-ZE-BRUECKENSPANNE', { zaehne: [43, 44, 45, 46] }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja',
      befund: 'UK: fehlend 34, 35, 36, 44, 45', begr: 'Im Unterkiefer fehlen fünf Zähne; zwei Brücken überschreiten die Grenze der Regelversorgung (höchstens vier fehlende Zähne je Kiefer).', auflage: 'Brücke 43, 44, 45, 46 nicht befürwortet; herausnehmbarer Ersatz.',
      kontext: 'Im Unterkiefer fehlen 34, 35, 36, 44 und 45; geplant sind zwei Brücken. Eine Wahl als andersartige Versorgung ist nicht dokumentiert.',
      kern: 'Bei fünf fehlenden Zähnen im Unterkiefer ist die Brückengrenze (vier je Kiefer, § 56 Abs. 2 SGB V) überschritten; Auflage übernehmen: TP an 43–46 leeren, Engine neu rechnen lassen, neuen Antrag stellen.',
      kurz: 'Brückenspanne UK (berechtigt)', belege: [...belegeGE('GE-ZE-BRUECKENSPANNE'), ...belegeGA('GA-ZE-BRUECKENSPANNE'), ...NEU_BELEGE], tags: ['bruecke', 'spanne'], schwer: 'mittel' });
  }
  const q = pick([1, 2]); const sp = [q * 10 + 3, q * 10 + 4, q * 10 + 5, q * 10 + 6, q * 10 + 7];
  if (!frei(ctx, sp)) return null; sp.forEach((z) => ctx.belegt.add(z));
  setz(P, sp[0], 'ww', 'K'); [sp[1], sp[2], sp[3]].forEach((z) => setz(P, z, 'f', 'B')); setz(P, sp[4], 'kw', 'K');
  fz(P, '2.3', sp); P.versorgung.push(`Brücke ${spanne(sp)}`);
  return einspruchTeil('GE-ZE-BRUECKENSPANNE', `Die Brücke ${spanne(sp)} ersetzt drei Zähne im Seitenzahngebiet und liegt innerhalb der gesetzlichen Grenze (drei je Seitenzahngebiet, vier je Kiefer); die Pfeiler sind parodontal belastbar.`, {
    befund: `Lücke ${sp[1]}–${sp[3]}`, begr: `Brückenspanne ${spanne(sp)} statisch ungünstig und über der Regelversorgungsgrenze.`, auflage: `Brücke ${liste(sp)} nicht befürwortet; Versorgung mit Teilprothese.`,
    kontext: `Pfeiler ${sp[0]} und ${sp[4]}: Sondierungstiefen bis 3 mm, Lockerungsgrad 0, Knochenabbau unter 20 %. Im Kiefer fehlen nur ${sp[1]}, ${sp[2]} und ${sp[3]}.`,
    kurz: `Brücke ${spanne(sp)} (unberechtigt, Einspruch)`, tags: ['bruecke', 'spanne'], schwer: 'mittel' });
};

ZE['GE-ZE-BEFUNDKLASSE-FALSCH'] = (ctx) => {
  if (!frei(ctx, [35, 36, 37, 47, 48, 17])) return null; [35, 36, 37, 47, 48, 17].forEach((z) => ctx.belegt.add(z));
  const P = ctx.P; setz(P, 35, 'ww', 'K'); setz(P, 36, 'f', 'B'); setz(P, 37, 'kw', 'K'); setz(P, 47, 'f', '');
  const vari = pick(['recht', 'acht', 'antagonist']);
  if (vari === 'recht') setz(P, 48, 'f', '');
  fz(P, '2.1', [35, 36, 37]); P.versorgung.push('Brücke 35–37');
  const g1 = { befund: 'UK: 36 und 47 fehlen', begr: 'Befund 2.1 nicht ansetzbar, da Freiendsituation (Zahn 47 fehlt).', auflage: 'Befund 3.1 statt 2.1 für den Unterkiefer.' };
  if (vari === 'recht') {
    return teil({ ge: ['GE-ZE-BEFUNDKLASSE-FALSCH'], ga: ['GA-ZE-REGEL-WIDERSPRUCH-ENGINE'], ops: ops('GA-ZE-REGEL-WIDERSPRUCH-ENGINE', {}), empf: 'akzeptieren', recht: 'ja', ...g1,
      kontext: 'Im Unterkiefer fehlen 36, 47 und 48; 17 ist vorhanden und hat keinen Antagonisten, die Lücke 47 ist versorgungsbedürftig. Der Festzuschuss 2.1 wurde von Hand gewählt.',
      kern: 'Ein fehlender Zahn 7 ohne verwendbaren Zahn 8 löst eine Freiendsituation aus; der Gutachter hat recht (3.1 statt 2.1). Nichts von Hand an Zeile R oder den Festzuschüssen ändern: die Engine rechnet aus Zeile B neu; den Patienten über den geänderten Festzuschuss informieren.',
      kurz: 'Befundklasse 3.1 statt 2.1 (berechtigt)', belege: [...belegeGE('GE-ZE-BEFUNDKLASSE-FALSCH'), ...belegeGA('GA-ZE-REGEL-WIDERSPRUCH-ENGINE'), 'T-PATIENT-GUTACHTEN-ERKLAERUNG'], tags: ['befundklasse'], schwer: 'schwer' });
  }
  const k = vari === 'acht' ? 'Zahn 48 ist vorhanden, kariesfrei und als Brückenanker verwendbar; damit liegt keine Freiendsituation vor.' : 'Für 47 besteht keine Versorgungsnotwendigkeit, weil der Antagonist 17 fehlt; dann liegt nach den Zählregeln keine Freiendsituation vor.';
  if (vari === 'antagonist') { setz(P, 17, 'f', ''); }
  return einspruchTeil('GE-ZE-BEFUNDKLASSE-FALSCH', `${k} Befund 2.1 ist ansetzbar.`, {
    ...g1, kontext: vari === 'acht' ? 'Zahn 48 ist vorhanden, kariesfrei, gut erhalten und steht aufrecht; 47 fehlt.' : 'Im Oberkiefer fehlt 17 seit Jahren; 47 fehlt, ein Antagonist ist nicht vorhanden und nicht geplant.',
    kurz: 'Befundklasse (unberechtigt, Einspruch)', tags: ['befundklasse'], schwer: 'schwer' });
};

ZE['GE-ZE-TELESKOP-STATT-MODELLGUSS'] = (ctx) => {
  if (!frei(ctx, [13, 14, 15, 16, 17, 23, 24, 25, 26, 27])) return null;
  [13, 14, 15, 16, 17, 23, 24, 25, 26, 27].forEach((z) => ctx.belegt.add(z));
  const P = ctx.P; [15, 16, 17, 25, 26, 27].forEach((z) => setz(P, z, 'f', 'E'));
  const recht = chance(0.45);
  setz(P, 14, 'ww', 'T'); setz(P, 24, 'ww', 'T');
  if (recht) {
    setz(P, 13, 'ww', 'T');
    fz(P, '3.1', [15, 16, 17, 25, 26, 27]); fz(P, '3.2', [13]); fz(P, '3.2', [14]); fz(P, '3.2', [24]);
    P.versorgung.push('Teleskopprothese OK auf 13, 14, 24');
    return teil({ ge: ['GE-ZE-TELESKOP-STATT-MODELLGUSS'], ga: ['GA-ZE-TELESKOP-NICHT'], ops: ops('GA-ZE-TELESKOP-NICHT', { zahn: '13' }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja',
      befund: 'OK: beidseitig bis 14 bzw. 24 verkürzte Zahnreihe', begr: 'Befund 3.2 ist je Kiefer höchstens zweimal ansetzbar; ein drittes Teleskop gehört nicht zur Regelversorgung.', auflage: 'Teleskopkrone an 13 nicht befürwortet; Verankerung mit gegossener Halte- und Stützvorrichtung.',
      kontext: 'Geplant und abgerechnet ist Befund 3.2 dreimal (13, 14, 24). Eine Wahl des dritten Teleskops als gleichartige Versorgung mit Mehrkostenvereinbarung liegt nicht vor.',
      kern: 'Befund 3.2 ist nur zweimal je Kiefer ansetzbar; die Auflage zu 13 ist berechtigt: TP an 13 leeren, die Engine setzt die Festzuschüsse, neuen Antrag stellen. Wünscht der Patient das dritte Teleskop, ist es gleichartige Versorgung mit Mehrkosten.',
      kurz: 'drittes Teleskop 13 (berechtigt)', belege: [...belegeGE('GE-ZE-TELESKOP-STATT-MODELLGUSS'), ...belegeGA('GA-ZE-TELESKOP-NICHT'), ...NEU_BELEGE], tags: ['teleskop'], schwer: 'schwer' });
  }
  setz(P, 13, 'ww', 'T'); setz(P, 23, 'ww', 'T');
  fz(P, '3.1', [15, 16, 17, 25, 26, 27]); fz(P, '3.2', [14]); fz(P, '3.2', [24]);
  P.versorgung.push('Teleskopprothese OK auf 13, 14, 23, 24');
  return einspruchTeil('GE-ZE-TELESKOP-STATT-MODELLGUSS', 'Die Teleskope an 13 und 23 sind eine gleichartige Wahlversorgung mit Mehrkostenvereinbarung; angesetzt ist 3.2 nur zweimal (14, 24). Der Festzuschuss ist richtig ermittelt, eine Ablehnung der Teleskope ist nicht Gegenstand der Begutachtung.', {
    befund: 'OK: verkürzte Zahnreihe bis 13/14 und 23/24', begr: 'Teleskopkronen an 13 und 23 nicht befürwortet; Versorgung mit Modellgussprothese und gegossener Halte- und Stützvorrichtung.', auflage: 'Teleskopkrone an 13 und an 23 streichen.',
    kontext: 'Mehrkostenvereinbarung für die zusätzlichen Teleskope 13 und 23 unterschrieben; Festzuschuss 3.2 nur an 14 und 24 angesetzt.', kurz: 'Teleskope 13/23 als Wahlleistung (Einspruch)', tags: ['teleskop', 'gleichartig'], schwer: 'schwer' });
};

ZE['GE-ZE-WUNSCHVERSORGUNG-ABGELEHNT'] = (ctx) => {
  const [z] = nimm(ctx, [[36], [46], [16], [26]]) || [];
  if (!z) return null;
  const P = ctx.P; setz(P, z, 'ww', 'K'); fz(P, '1.1', [z]); P.versorgung.push(`vollkeramische Krone ${z} (gleichartig)`);
  return einspruchTeil('GE-ZE-WUNSCHVERSORGUNG-ABGELEHNT', `Befund 1.1 an ${z} ist unstreitig ansetzbar; der Versicherte darf gleichartigen Zahnersatz wählen und trägt die Mehrkosten selbst. Die Mehrleistung ist nicht Gegenstand der Begutachtung.`, {
    ergebnis: 'nicht_befuerwortet', befund: `${z}: weitgehend zerstört`, begr: pick([`Geplante Versorgung an ${z} geht über das Notwendige hinaus; Regelversorgung ausreichend.`, `Die vollkeramische Krone ${z} ist nicht notwendig; eine metallische Vollkrone genügt.`]), auflage: 'Planung der Regelversorgung.',
    kontext: `Befund ww an ${z} mit Röntgen belegt; Aufklärung über die Regelversorgung und Mehrkostenvereinbarung für die vollkeramische Krone unterschrieben.`,
    kurz: `Wunschversorgung ${z} (Einspruch)`, tags: ['gleichartig'], schwer: 'mittel' });
};

ZE['GE-ZE-METALLBASIS'] = (ctx) => {
  const kiefer = pick(['OK', 'UK']); const zs = kiefer === 'OK' ? OK.filter((z) => z % 10 !== 8) : UK.filter((z) => z % 10 !== 8);
  if (!frei(ctx, zs)) return null; zs.forEach((z) => ctx.belegt.add(z));
  const P = ctx.P; zs.forEach((z) => setz(P, z, 'f', 'E'));
  fz(P, kiefer === 'OK' ? '4.2' : '4.4', zs); fz(P, '4.5', zs); P.klinisch[`metallbasis${kiefer}`] = true; P.versorgung.push(`Totalprothese ${kiefer} mit Metallbasis`);
  const g1 = { befund: `${kiefer} zahnlos`, begr: `Metallbasis ${kiefer} nicht begründet; Kunststoffbasis ausreichend.`, auflage: `Zuschlag 4.5 für den ${kiefer} entfällt.` };
  if (chance(0.5)) {
    return teil({ ge: ['GE-ZE-METALLBASIS'], ga: ['GA-ZE-METALLBASIS-NICHT'], ops: ops('GA-ZE-METALLBASIS-NICHT', { kiefer }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...g1,
      kontext: `Erste Totalprothese im ${kiefer}; kein Torus, keine Exostosen, keine Basisbrüche in der Vorgeschichte.`,
      kern: `Eine Metallbasis ist bei Totalprothesen nur im begründeten Ausnahmefall Kassenleistung; ein solcher liegt nicht vor. Auflage übernehmen (metallbasis${kiefer} aus), neuen Antrag stellen.`,
      kurz: `Metallbasis ${kiefer} (berechtigt)`, belege: [...belegeGE('GE-ZE-METALLBASIS'), ...belegeGA('GA-ZE-METALLBASIS-NICHT'), ...NEU_BELEGE], tags: ['metallbasis'], schwer: 'leicht' });
  }
  const grund = kiefer === 'OK' ? pick(['ausgeprägter Torus palatinus', 'drei Basisbrüche der alten Prothese in vier Jahren']) : pick(['Exostosen lingual beidseits', 'zwei Basisbrüche der Vorprothese']);
  return einspruchTeil('GE-ZE-METALLBASIS', `Es liegt ein begründeter Ausnahmefall vor (${grund}); die Metallbasis ist dann Kassenleistung.`, {
    ...g1, kontext: `Befund ${kiefer}: ${grund}, mit Foto und Reparaturhistorie dokumentiert.`, kurz: `Metallbasis ${kiefer} (unberechtigt, Einspruch)`, tags: ['metallbasis'], schwer: 'mittel' });
};

ZE['GE-ZE-STUETZSTIFT'] = (ctx) => {
  const zs = [...OK, ...UK].filter((z) => z % 10 !== 8);
  if (!frei(ctx, zs)) return null; zs.forEach((z) => ctx.belegt.add(z));
  const P = ctx.P; zs.forEach((z) => setz(P, z, 'f', 'E'));
  fz(P, '4.2', OK.filter((z) => z % 10 !== 8)); fz(P, '4.4', UK.filter((z) => z % 10 !== 8)); fz(P, '4.9', zs); P.klinisch.stuetzstift = true; P.versorgung.push('Totalprothesen OK und UK mit Stützstiftregistrierung');
  const g1 = { befund: 'OK und UK zahnlos', begr: 'Kieferrelation mit einfachen Methoden bestimmbar.', auflage: 'Stützstiftregistrierung entfällt (Zuschlag 4.9).' };
  if (chance(0.45)) {
    return teil({ ge: ['GE-ZE-STUETZSTIFT'], ga: ['GA-ZE-STUETZSTIFT-NICHT'], ops: ops('GA-ZE-STUETZSTIFT-NICHT', {}), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...g1,
      kontext: 'Die Bissnahme mit Wachswällen war reproduzierbar; besondere Schwierigkeiten sind nicht dokumentiert.',
      kern: 'Ohne dokumentierte Schwierigkeit bei der Bestimmung der Kieferrelation ist 4.9 nicht ansetzbar; Auflage übernehmen (stuetzstift aus) und neuen Antrag stellen.',
      kurz: 'Stützstift (berechtigt)', belege: [...belegeGE('GE-ZE-STUETZSTIFT'), ...belegeGA('GA-ZE-STUETZSTIFT-NICHT'), ...NEU_BELEGE], tags: ['stuetzstift'], schwer: 'leicht' });
  }
  return einspruchTeil('GE-ZE-STUETZSTIFT', 'Die Lagebeziehung der Kiefer war mit einfachen Methoden nicht reproduzierbar (zwei dokumentierte Bissnahmen mit abweichender Bisslage, starke Atrophie); Befund 4.9 ist ansetzbar.', {
    ...g1, kontext: 'Kartei: Bissnahme zweimal wiederholt, jeweils abweichende Bisslage; ausgeprägte Atrophie des Unterkiefers.', kurz: 'Stützstift (unberechtigt, Einspruch)', tags: ['stuetzstift'], schwer: 'mittel' });
};

ZE['GE-ZE-INTERIM'] = (ctx) => {
  const P = ctx.P;
  if (chance(0.5)) {
    if (!frei(ctx, [12, 11, 21, 22])) return null; [12, 11, 21, 22].forEach((z) => ctx.belegt.add(z));
    setz(P, 11, 'x', 'B'); setz(P, 21, 'x', 'B'); setz(P, 12, 'ww', 'K'); setz(P, 22, 'ww', 'K');
    fz(P, '2.2', [12, 11, 21, 22]); fz(P, '5.1', [11, 21]); P.weitere.interimOK = true; P.versorgung.push('Interimsprothese OK, danach Brücke 12–22');
    return einspruchTeil('GE-ZE-INTERIM', 'Nach Extraktion von 11 und 21 ist die endgültige Brücke erst nach Ausheilung möglich; es fehlen Frontzähne, die Interimsversorgung ist nach Richtlinie angezeigt.', {
      befund: '11, 21: nicht erhaltungswürdig', begr: 'Interimsversorgung OK nicht erforderlich.', auflage: 'Befund 5.1 für 11 und 21 entfällt.',
      kontext: 'Extraktion 11 und 21 geplant, Eingliederung der Brücke frühestens drei Monate nach Ausheilung; der Patient ist im Beruf auf ein geschlossenes Frontzahnbild angewiesen.', kurz: 'Interim Front (unberechtigt, Einspruch)', tags: ['interim'], schwer: 'mittel' });
  }
  const [z] = nimm(ctx, [[36], [46]]) || [];
  if (!z) return null;
  setz(P, z, 'x', ''); fz(P, '5.1', [z]); P.weitere.interimUK = true; P.versorgung.push(`Interimsversorgung UK nach Extraktion ${z}`);
  return teil({ ge: ['GE-ZE-INTERIM'], ga: ['GA-ZE-INTERIM-NICHT'], ops: ops('GA-ZE-INTERIM-NICHT', { kiefer: 'UK' }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja',
    befund: `${z}: nicht erhaltungswürdig, Seitenzahngebiet`, begr: 'Interimsversorgung UK nicht erforderlich; keine Frontzähne betroffen, Bisslage gesichert.', auflage: 'Befund 5.1 im UK entfällt.',
    kontext: `Nur ${z} wird entfernt; Front und Prämolaren vollständig, Bisslage stabil abgestützt.`,
    kern: `Bei Verlust nur von ${z} ohne fehlende Frontzähne und mit gesicherter Bisslage ist keine Interimsversorgung angezeigt; Auflage übernehmen (interimUK aus), neuen Antrag stellen.`,
    kurz: 'Interim UK (berechtigt)', belege: [...belegeGE('GE-ZE-INTERIM'), ...belegeGA('GA-ZE-INTERIM-NICHT'), ...NEU_BELEGE], tags: ['interim'], schwer: 'leicht' });
};

ZE['GE-ZE-GEGENBEZAHNUNG'] = (ctx) => {
  const paar = pick([[17, 47], [27, 37], [37, 27], [47, 17]]);
  if (!frei(ctx, paar)) return null; paar.forEach((z) => ctx.belegt.add(z));
  const [z, ant] = paar; const P = ctx.P;
  setz(P, z, 'ww', 'K'); setz(P, ant, 'f', ''); fz(P, '1.1', [z]); P.versorgung.push(`Krone ${z}`);
  const g1 = { befund: `${z}: ohne Antagonist (${ant} fehlt)`, begr: `Zahn ${z} ohne Antagonist und nicht als Anker benötigt.`, auflage: `Krone ${z} nicht indiziert.` };
  if (chance(0.5)) {
    return teil({ ge: ['GE-ZE-GEGENBEZAHNUNG'], ga: ['GA-ZE-KRONE-NICHT-NOETIG'], ops: ops('GA-ZE-KRONE-NICHT-NOETIG', { zahn: Z(z) }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...g1,
      kontext: `Der Ersatz von ${ant} ist nicht geplant, der Patient lehnt Zahnersatz im Gegenkiefer ab; ${z} ist kein Anker.`,
      kern: `Ein Zahn, der auf Dauer ohne Antagonist bleibt und nicht als Anker dient, ist nicht zu überkronen (Zahnersatz-Richtlinie Nr. 17); Auflage übernehmen (Befund und TP an ${z} leeren), neuen Antrag stellen.`,
      kurz: `Krone ${z} ohne Antagonist (berechtigt)`, belege: [...belegeGE('GE-ZE-GEGENBEZAHNUNG'), ...belegeGA('GA-ZE-KRONE-NICHT-NOETIG'), ...NEU_BELEGE], tags: ['gegenbezahnung'], schwer: 'leicht' });
  }
  return einspruchTeil('GE-ZE-GEGENBEZAHNUNG', `Die Gegenbezahnung wird im Rahmen der Gesamtplanung hergestellt (${ant} wird ersetzt); das genügt nach Richtlinie, die Krone an ${z} ist angezeigt.`, {
    ...g1, kontext: `Gesamtplanung: Ersatz von ${ant} ${pick(['durch Implantat, bereits inseriert', 'mit Teilprothese im Gegenkiefer, Antrag parallel gestellt'])}.`, kurz: `Krone ${z} (unberechtigt, Einspruch)`, tags: ['gegenbezahnung'], schwer: 'mittel' });
};

ZE['GE-ZE-SUPRA-AUSNAHMEFALL'] = (ctx) => {
  const sp = nimm(ctx, [[35, 36, 37], [45, 46, 47], [15, 16, 17], [25, 26, 27]]);
  if (!sp) return null;
  const [a, z, b] = sp; const P = ctx.P; setz(P, z, 'f', 'S'); fz(P, '2.1', sp); P.klinisch.supraRegel.push(Z(z)); P.versorgung.push(`Implantatkrone ${z}`);
  const g1 = { befund: `Einzelzahnlücke ${z}`, begr: `Kein Ausnahmefall nach Nr. 36 Zahnersatz-Richtlinie für die Implantatkrone ${z}: Nachbarzahn ${b} überkronungsbedürftig.`, auflage: `Suprakonstruktion ${z} nicht als Regelversorgung.` };
  if (chance(0.5)) {
    setz(P, b, 'kw', '');
    return teil({ ge: ['GE-ZE-SUPRA-AUSNAHMEFALL'], ga: ['GA-ZE-SUPRA-KEIN-AUSNAHMEFALL'], ops: ops('GA-ZE-SUPRA-KEIN-AUSNAHMEFALL', { zahn: Z(z) }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...g1,
      kontext: `Nachbarzahn ${b} trägt eine Krone mit Randspalt (Befund kw); ${a} ist kariesfrei.`,
      kern: `Ein überkronungsbedürftiger Nachbarzahn schließt den Ausnahmefall aus; Auflage übernehmen (${z} aus supraRegel), der Patient behält den Festzuschuss der Befundsituation vor dem Implantat, neuen Antrag stellen.`,
      kurz: `Supra ${z} kein Ausnahmefall (berechtigt)`, belege: [...belegeGE('GE-ZE-SUPRA-AUSNAHMEFALL'), ...belegeGA('GA-ZE-SUPRA-KEIN-AUSNAHMEFALL'), ...NEU_BELEGE], tags: ['implantat', 'supra'], schwer: 'schwer' });
  }
  return einspruchTeil('GE-ZE-SUPRA-AUSNAHMEFALL', `Die Voraussetzungen der Nr. 36 a liegen vor: zahnbegrenzte Einzelzahnlücke ${z}, kein PAR-Bedarf, Nachbarzähne ${a} und ${b} kariesfrei und nicht überkronungsbedürftig.`, {
    ...g1, kontext: `Nachbarzähne ${a} und ${b} kariesfrei, unversorgt, Sondierungstiefen bis 3 mm; aktueller Befund mit Bissflügelaufnahme.`, kurz: `Supra ${z} (unberechtigt, Einspruch)`, tags: ['implantat', 'supra'], schwer: 'schwer' });
};

ZE['GE-ZE-ADHAESIVBRUECKE'] = (ctx) => {
  const paar = nimm(ctx, [[11, 12], [21, 22], [41, 42], [31, 32]]);
  if (!paar) return null;
  const [a, g] = paar; const P = ctx.P; setz(P, a, '', 'A'); setz(P, g, 'f', 'B'); fz(P, '2.1', paar); P.versorgung.push(`Adhäsivbrücke ${a}–${g}`);
  const g1 = { befund: `Lücke ${g}, Pfeiler ${a}`, begr: `Adhäsivbrücke ${a}–${g} nicht indiziert, Schmelzangebot an ${a} unzureichend.`, auflage: `Adhäsivbrücke ${a}, ${g} nicht befürwortet.` };
  if (chance(0.45)) {
    return teil({ ge: ['GE-ZE-ADHAESIVBRUECKE'], ga: ['GA-ZE-ADHAESIVBRUECKE-NICHT'], ops: ops('GA-ZE-ADHAESIVBRUECKE-NICHT', { zaehne: [a, g] }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ...g1,
      kontext: `${a} hat palatinal bzw. lingual eine große Kompositfüllung; das Schmelzangebot für den Klebeflügel ist gering.`,
      kern: `Ohne ausreichendes Schmelzangebot an ${a} ist die Adhäsivbrücke nicht angezeigt; Auflage übernehmen (TP an ${a} und ${g} leeren), die Engine setzt die Regelversorgung, neuen Antrag stellen.`,
      kurz: `Adhäsivbrücke ${a}–${g} (berechtigt)`, belege: [...belegeGE('GE-ZE-ADHAESIVBRUECKE'), ...belegeGA('GA-ZE-ADHAESIVBRUECKE-NICHT'), ...NEU_BELEGE], tags: ['adhaesivbruecke'], schwer: 'mittel' });
  }
  return einspruchTeil('GE-ZE-ADHAESIVBRUECKE', `Der Pfeiler ${a} ist kariesfrei und hat ein ausreichendes Schmelzangebot; der Nachbarzahn ist weder überkronungs- noch erneuerungsbedürftig.`, {
    ...g1, kontext: `${a} kariesfrei, ohne Füllungen, Schmelz palatinal bzw. lingual intakt (Foto vom ${dstr(ctx.befundDatum)}); Patient ${int(15, 19)} Jahre.`, kurz: `Adhäsivbrücke ${a}–${g} (unberechtigt, Einspruch)`, tags: ['adhaesivbruecke'], schwer: 'mittel' });
};

ZE['GE-ZE-VERBLENDUNG'] = (ctx) => {
  const [z] = nimm(ctx, [[16], [17], [26], [27], [36], [37], [46], [47], [35], [45]]) || [];
  if (!z) return null;
  const P = ctx.P; setz(P, z, 'kw', 'KV'); fz(P, '1.1', [z]); P.versorgung.push(`verblendete Krone ${z} (gleichartig)`);
  if (chance(0.6)) {
    return teil({ ge: ['GE-ZE-VERBLENDUNG'], empf: 'patient_informieren', recht: 'ja',
      befund: `${z}: Krone erneuerungsbedürftig`, begr: `Verblendung an ${z} außerhalb des Verblendbereichs nicht zuschussfähig.`, auflage: `Krone ${z} befürwortet; die Verblendung trägt der Versicherte.`,
      kontext: `Geplant ist eine verblendete Krone an ${z}; angesetzt ist nur 1.1, kein Zuschlag 1.3.`,
      kern: `Außerhalb des Verblendbereichs ist die Verblendung an ${z} gleichartige Versorgung: Festzuschuss 1.1 bleibt, die Mehrkosten trägt der Patient; nichts am Plan ändern, den Patienten informieren.`,
      kurz: `Verblendung ${z} (Patient informieren)`, belege: [...belegeGE('GE-ZE-VERBLENDUNG'), 'T-PATIENT-GUTACHTEN-ERKLAERUNG'], tags: ['verblendung'], schwer: 'leicht' });
  }
  return teil({ ge: ['GE-ZE-VERBLENDUNG'], empf: 'einspruch_obergutachten', recht: 'teilweise', ergebnis: 'nicht_befuerwortet',
    befund: `${z}: Krone erneuerungsbedürftig`, begr: `Verblendung an ${z} außerhalb des Verblendbereichs nicht zuschussfähig; die Planung wird daher nicht befürwortet.`, auflage: 'Neuplanung ohne Verblendung.',
    kontext: `Die Verblendung an ${z} ist als gleichartige Versorgung mit Mehrkostenvereinbarung geplant; angesetzt ist nur 1.1.`,
    kern: `Die Aussage zur Verblendung an ${z} stimmt, sie ist aber kein Grund, den Plan abzulehnen: gleichartige Versorgung, Festzuschuss 1.1 bleibt. Vorgehen: ${pick(KOLLEGIAL)}, sonst binnen eines Monats Einspruch bei der KZV (Obergutachten).`,
    kurz: `Ablehnung wegen Verblendung ${z} (Einspruch)`, belege: [...belegeGE('GE-ZE-VERBLENDUNG'), ...EINSPRUCH_BELEGE], tags: ['verblendung'], schwer: 'mittel' });
};

ZE['GE-ZE-ROENTGEN-FEHLT'] = (ctx) => {
  const [z] = nimm(ctx, [[16], [26], [36], [46], [14], [24], [34], [44]]) || [];
  if (!z) return null;
  const P = ctx.P; setz(P, z, 'ww', 'K'); fz(P, '1.1', [z]); P.versorgung.push(`Krone ${z}`);
  const was = pick(['OPG', `Einzelbild ${z}`, 'Bissflügelaufnahmen']);
  const modelle = chance(0.35);
  const ga = ['GA-ZE-ROENTGEN-NACHREICHEN', ...(modelle ? ['GA-ZE-UNTERLAGEN-MODELLE'] : [])];
  const o = [...ops('GA-ZE-ROENTGEN-NACHREICHEN', { was }), ...(modelle ? ops('GA-ZE-UNTERLAGEN-MODELLE', { was: 'Planungsmodelle' }) : [])];
  return teil({ ge: ['GE-ZE-ROENTGEN-FEHLT'], ga, ops: o, empf: 'akzeptieren', recht: 'ja', ergebnis: 'nicht_befuerwortet',
    befund: 'Beurteilung nach Aktenlage', begr: `Aktuelles ${was} fehlt${modelle ? ', Planungsmodelle liegen nicht vor' : ''}; eine Beurteilung ist bis dahin nicht möglich.`, auflage: `${was}${modelle ? ' und Planungsmodelle' : ''} nachreichen; Begutachtung bis dahin ausgesetzt.`,
    kontext: `Ein aktuelles ${was} vom ${dstr(plusTage(ctx.planDatum, -int(10, 60)))} liegt in der Praxis vor, wurde aber nicht mitgeschickt.${modelle ? ' Planungsmodelle sind vorhanden.' : ''}`,
    kern: `Die Unterlagen fehlen tatsächlich; kein Einspruch, sondern unverzüglich nachreichen (${was}${modelle ? ', Planungsmodelle' : ''}). Angeforderte Unterlagen werden nach BEMA vergütet; Plan bleibt unverändert.`,
    kurz: `${was} nachreichen`, belege: [...belegeGE('GE-ZE-ROENTGEN-FEHLT'), ...ga.flatMap(belegeGA)], tags: ['unterlagen'], schwer: 'leicht' });
};

function ganzPlanZE(ctx, n) { // allgemeine Planung für Ablehnungen des ganzen Plans
  const P = ctx.P; const zs = [];
  for (const k of shuffle([[16], [26], [36], [46], [15], [25], [14], [24]])) { if (zs.length >= n) break; if (frei(ctx, k)) { ctx.belegt.add(k[0]); zs.push(k[0]); } }
  for (const z of zs) { setz(P, z, pick(['ww', 'kw']), 'K'); fz(P, '1.1', [z]); }
  P.versorgung.push(`Kronen ${liste(zs)}`);
  return zs;
}

ZE['GE-ZE-PAR-VORBEHANDLUNG'] = (ctx) => {
  const zs = ganzPlanZE(ctx, int(2, 4));
  const g1 = { ergebnis: 'nicht_befuerwortet', befund: `Sondierungstiefen bis ${int(5, 7)} mm, Blutung auf Sondieren generalisiert`, begr: 'Vor prothetischer Versorgung ist eine systematische Parodontitistherapie erforderlich.', auflage: 'Neuplanung nach Abschluss der PAR-Behandlung.' };
  if (chance(0.5)) {
    return teil({ ge: ['GE-ZE-PAR-VORBEHANDLUNG'], ga: ['GA-ZE-PAR-VORBEHANDLUNG'], ops: ops('GA-ZE-PAR-VORBEHANDLUNG', {}), empf: 'akzeptieren', recht: 'ja', ...g1,
      kontext: `Eigener Befund: Sondierungstiefen bis ${int(5, 6)} mm an mehreren Zähnen; eine PAR-Behandlung ist weder beantragt noch durchgeführt.`,
      kern: 'Es liegt eine behandlungsbedürftige Parodontitis vor (Sondierungstiefen ab 4 mm); Auflage annehmen: HKP zurückstellen, PAR-Plan anlegen, nach Abschluss neu planen und den Patienten informieren.',
      kurz: 'PAR-Vorbehandlung (berechtigt, zurückstellen)', belege: [...belegeGE('GE-ZE-PAR-VORBEHANDLUNG'), ...belegeGA('GA-ZE-PAR-VORBEHANDLUNG'), 'T-PATIENT-GUTACHTEN-ERKLAERUNG'], tags: ['par', 'vorbehandlung'], schwer: 'leicht', zaehne: zs });
  }
  const gen = plusTage(ctx.planDatum, -int(200, 300));
  return einspruchTeil('GE-ZE-PAR-VORBEHANDLUNG', `Die PAR-Behandlung ist abgeschlossen (Genehmigung ${dstr(gen)}, AIT ${dstr(plusTage(gen, 30))}, Befundevaluation mit Sondierungstiefen bis 3 mm); Zahnersatz-Richtlinie Nr. 11 e ist erfüllt.`, {
    ...g1, kontext: `PAR genehmigt am ${dstr(gen)}, AIT am ${dstr(plusTage(gen, 30))}, Befundevaluation am ${dstr(plusTage(gen, 130))}: Sondierungstiefen höchstens 3 mm. Der Gutachter hatte nur das ältere Röntgenbild.`, kurz: 'PAR-Vorbehandlung (unberechtigt, Einspruch)', tags: ['par', 'vorbehandlung'], schwer: 'mittel', zaehne: zs });
};

ZE['GE-ZE-MUNDHYGIENE'] = (ctx) => {
  const zs = ganzPlanZE(ctx, int(2, 3));
  const g1 = { ergebnis: 'nicht_befuerwortet', befund: `Plaque und Blutung generalisiert, API über ${int(60, 80)} %`, begr: 'Mundhygiene unzureichend; aufwendige festsitzende Versorgung derzeit nicht angezeigt.', auflage: 'Mundhygiene verbessern, danach neu planen.' };
  if (chance(0.5)) {
    return teil({ ge: ['GE-ZE-MUNDHYGIENE'], empf: 'akzeptieren', recht: 'ja', ...g1,
      kontext: `Eigene Indizes: API ${int(65, 85)} %, zwei Recall-Termine versäumt; eine Unterweisung ist nicht dokumentiert.`,
      kern: 'Die eigene Dokumentation bestätigt die unzureichende Mundhygiene; kein Einspruch. Mundhygiene mit dem Patienten verbessern und dokumentieren, Behandlungsziel neu bestimmen und dann neu planen.',
      kurz: 'Mundhygiene (berechtigt)', belege: [...belegeGE('GE-ZE-MUNDHYGIENE'), 'T-PATIENT-GUTACHTEN-ERKLAERUNG'], tags: ['mundhygiene'], schwer: 'leicht', zaehne: zs });
  }
  return einspruchTeil('GE-ZE-MUNDHYGIENE', `Die Mundhygiene ist nach Unterweisung dokumentiert verbessert (API von ${int(60, 75)} % auf ${int(15, 25)} %), der Patient nimmt den Recall wahr; die Bedingung ist erfüllt.`, {
    ...g1, kontext: `Indizes in der Kartei: API vor sechs Monaten ${int(60, 75)} %, aktuell ${int(15, 25)} %; Bonusheft lückenlos, Recall eingehalten. Der Gutachter hat den Patienten nicht untersucht.`, kurz: 'Mundhygiene (unberechtigt, Einspruch)', tags: ['mundhygiene'], schwer: 'mittel', zaehne: zs });
};

ZE['GE-ZE-THERAPIESCHRITT'] = (ctx) => {
  const P = ctx.P;
  if (chance(0.5)) {
    if (!frei(ctx, [16, 17, 46, 47, 24, 25])) return null; [16, 17, 46, 47, 24, 25].forEach((z) => ctx.belegt.add(z));
    setz(P, 16, 'f', ''); setz(P, 17, 'f', ''); setz(P, 46, 'f', ''); setz(P, 47, 'f', ''); setz(P, 24, 'kw', 'K'); setz(P, 25, 'ww', 'K');
    fz(P, '1.1', [24]); fz(P, '1.1', [25]); P.versorgung.push('Kronen 24 und 25');
    return einspruchTeil('GE-ZE-THERAPIESCHRITT', 'Für die Lücke 46–47 besteht keine Versorgungsnotwendigkeit, weil die Antagonisten 16 und 17 fehlen; die Gesamtplanung ist dokumentiert, eine weitere Versorgungsnotwendigkeit besteht nicht.', {
      befund: 'Lücken 16–17 und 46–47 unversorgt', begr: 'Teilversorgung ohne Gesamtplanung nicht befürwortet; Versorgung der Lücke 46–47 fehlt.', auflage: 'Gesamtplanung beider Kiefer vorlegen.',
      kontext: 'Die Lücken 16–17 und 46–47 bestehen seit Jahren, stabile Abstützung auf den Prämolaren; der Patient wünscht keine Versorgung, Gesamtplanung in der Kartei.', kurz: 'Gesamtplanung (unberechtigt, Einspruch)', tags: ['therapieschritt'], schwer: 'schwer' });
  }
  const zs = ganzPlanZE(ctx, 2);
  return teil({ ge: ['GE-ZE-THERAPIESCHRITT'], ga: ['GA-ZE-THERAPIESCHRITT'], ops: ops('GA-ZE-THERAPIESCHRITT', { schritt: '1' }), empf: 'akzeptieren', recht: 'ja',
    befund: 'umfangreiche Gesamtsanierung beider Kiefer', begr: 'Die Versorgung ist in medizinisch sinnvollen Therapieschritten möglich; Festzuschüsse nach dem Gesamtbefund.', auflage: `Versorgung in Therapieschritten befürwortet: Schritt 1 Kronen ${liste(zs)}.`,
    kontext: 'Die Praxis hatte die Sanierung in Schritten geplant und im Begleitschreiben begründet.',
    kern: 'Der Gutachter befürwortet die Versorgung in Therapieschritten; die Vorgabe übernehmen (Therapieschritt 1 im Plan vermerken). Die Festzuschüsse werden nach dem Gesamtbefund ermittelt und sind insgesamt nicht höher.',
    kurz: 'Therapieschritt 1 (berechtigt)', belege: [...belegeGE('GE-ZE-THERAPIESCHRITT'), ...belegeGA('GA-ZE-THERAPIESCHRITT')], tags: ['therapieschritt'], schwer: 'mittel' });
};

ZE['GE-ZE-BONUS'] = (ctx) => {
  const P = ctx.P; const zs = ganzPlanZE(ctx, int(1, 3)); P.bonus = 70;
  const jahr = pick([2022, 2023, 2024]);
  const g1 = { quelle: 'kasse', befund: '', begr: `Bonusheft lückenhaft: für das Kalenderjahr ${jahr} ist keine Untersuchung nachgewiesen.`, auflage: 'Festzuschuss 60 % (ohne Bonus).' };
  if (chance(0.5)) {
    return teil({ ge: ['GE-ZE-BONUS'], ga: ['GA-ZE-BONUS'], ops: ops('GA-ZE-BONUS', { bonus: 60 }), empf: 'patient_informieren', recht: 'ja', ergebnis: null, ...g1,
      kontext: `Kartei: im Jahr ${jahr} keine Untersuchung eingetragen; der Patient war nach eigener Angabe nicht beim Zahnarzt.`,
      kern: `Die Untersuchung für ${jahr} fehlt auch in der Kartei; der Bonus entfällt zu Recht. Bonus im Plan auf 60 % setzen und den Patienten über den höheren Eigenanteil informieren.`,
      kurz: 'Bonus entfällt (berechtigt)', belege: [...belegeGE('GE-ZE-BONUS'), ...belegeGA('GA-ZE-BONUS'), 'T-PATIENT-GUTACHTEN-ERKLAERUNG'], tags: ['bonus'], schwer: 'leicht', zaehne: zs });
  }
  return teil({ ge: ['GE-ZE-BONUS'], empf: 'patient_informieren', recht: 'nein', wer: 'Patient', ergebnis: null, ...g1,
    kontext: `Kartei: eingehende Untersuchung am ${dstr(tag(jahr, int(2, 11), int(1, 28)))}; im Bonusheft fehlt nur der Stempel.`,
    kern: `Die Untersuchung ${jahr} ist in der Kartei belegt; die Praxis stellt einen Karteiauszug bzw. trägt den Stempel nach, der Patient reicht den Nachweis bei der Kasse ein. Am Plan nichts ändern.`,
    kurz: 'Bonus (Nachweis vorhanden)', belege: [...belegeGE('GE-ZE-BONUS'), 'T-PATIENT-WIDERSPRUCH-KASSE'], tags: ['bonus'], schwer: 'leicht', zaehne: zs });
};

ZE['GE-VERFAHREN-FRIST-UEBERSCHRITTEN'] = (ctx) => {
  const P = ctx.P; const zs = ganzPlanZE(ctx, int(1, 3));
  const spaet = chance(0.6);
  ctx.fristWochen = spaet ? int(7, 10) : 5;
  ctx.planDatum = plusTage(ctx.datum, -(ctx.fristWochen * 7 + int(0, 4)));
  ctx.adressat = 'patient';
  const g1 = { quelle: 'kasse_frist', befund: '', begr: '', auflage: '' };
  if (spaet) {
    return teil({ ge: ['GE-VERFAHREN-FRIST-UEBERSCHRITTEN'], empf: 'patient_informieren', recht: 'nein', wer: 'Patient', ergebnis: null, ...g1,
      kontext: `Antrag bei der Kasse eingegangen am ${dstr(ctx.planDatum)}; eine Mitteilung über die Einholung eines Gutachtens gab es nicht. Das Schreiben kommt nach ${ctx.fristWochen} Wochen.`,
      kern: 'Die Kasse hat binnen sechs Wochen weder entschieden noch rechtzeitig einen hinreichenden Grund mitgeteilt; die Genehmigung kann als erteilt gelten (begrenzt auf den Kassenanteil). Den Patienten informieren; er handelt gegenüber der Kasse selbst.',
      kurz: 'Frist überschritten (Patient informieren)', belege: belegeGE('GE-VERFAHREN-FRIST-UEBERSCHRITTEN'), tags: ['frist', 'genehmigungsfiktion'], schwer: 'mittel', zaehne: zs });
  }
  return teil({ ge: ['GE-VERFAHREN-FRIST-UEBERSCHRITTEN'], empf: 'patient_informieren', recht: 'ja', wer: 'Patient', ergebnis: null, ...g1,
    kontext: `Antrag eingegangen am ${dstr(ctx.planDatum)}; die Kasse hat nach zwei Wochen schriftlich mitgeteilt, dass ein Gutachten eingeholt wird. Jetzt sind fünf Wochen vergangen.`,
    kern: 'Die Kasse hat rechtzeitig mitgeteilt, dass ein Gutachten eingeholt wird, und die Sechs-Wochen-Frist läuft noch; eine Genehmigungsfiktion greift nicht. Den Patienten informieren, dass er abwarten muss.',
    kurz: 'Frist läuft noch (Patient informieren)', belege: belegeGE('GE-VERFAHREN-FRIST-UEBERSCHRITTEN'), tags: ['frist'], schwer: 'mittel', zaehne: zs });
};

// Vage Gutachten (Rückfrage)
function vageZE(ctx) {
  const P = ctx.P; const zs = ganzPlanZE(ctx, int(2, 4));
  const vari = pick(['gesamt', 'gesamt', 'ohnezahn', 'leer']);
  if (vari === 'ohnezahn') {
    return teil({ ge: ['GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT'], empf: 'rueckfrage', recht: 'offen',
      befund: 'mehrere Füllungen', begr: 'Überkronung nicht in allen Fällen indiziert; konservierende Versorgung teilweise ausreichend.', auflage: 'Planung entsprechend anpassen.',
      kontext: `Geplant sind Kronen an ${liste(zs)}; das Gutachten nennt keinen Zahn.`,
      kern: `Das Gutachten nennt keinen Zahn; Zahnnummern dürfen nicht geraten werden. Vor jeder Planänderung kollegial beim Gutachter nachfragen, welche der Kronen ${liste(zs)} gemeint ist und warum; die Einspruchsfrist von einem Monat im Blick behalten.`,
      kurz: 'Auflage ohne Zahnnummer (Rückfrage)', belege: [...belegeGE('GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT').filter((b) => b.startsWith('T-GA-STELLUNGNAHME') || b.startsWith('R-')), 'T-GA-STELLUNGNAHME-GUTACHTER', 'F-GA-EINSPRUCH-ZE', 'GA-ABLAUF-GUTACHTEN'], tags: ['vage'], schwer: 'mittel', zaehne: zs });
  }
  if (vari === 'leer') {
    return teil({ ge: [], empf: 'rueckfrage', recht: 'offen', ergebnis: 'nicht_befuerwortet',
      befund: 'siehe Unterlagen', begr: pick(['Die Planung kann in der vorliegenden Form nicht befürwortet werden.', 'Nach Prüfung der Unterlagen nicht befürwortet.']), auflage: 'Neuplanung.',
      kontext: `Geplant sind Kronen an ${liste(zs)}; das Gutachten nennt weder Befund noch Grund.`,
      kern: 'Das Gutachten nennt keinen nachprüfbaren Grund und keine konkrete Änderung; zuerst schriftlich beim Gutachter nachfragen (er soll konkrete Änderungen empfehlen) und die Einspruchsfrist von einem Monat sichern.',
      kurz: 'ohne Begründung (Rückfrage)', belege: ['T-GA-STELLUNGNAHME-GUTACHTER', 'R-BMVZ-A6-3', 'F-GA-EINSPRUCH-ZE', 'GA-ABLAUF-GUTACHTEN'], tags: ['vage'], schwer: 'mittel', zaehne: zs });
  }
  return teil({ ge: ['GE-ZE-GESAMTPLANUNG'], empf: 'rueckfrage', recht: 'offen', ergebnis: 'nicht_befuerwortet',
    befund: 'Restgebiss mit mehreren Füllungen', begr: pick(['Planung insgesamt nicht bedarfsgerecht; einfachere Versorgung ausreichend.', 'Die Gesamtplanung ist nicht schlüssig; eine einfachere Versorgung erscheint ausreichend.']), auflage: 'Vereinfachte Neuplanung.',
    kontext: `Geplant sind Kronen an ${liste(zs)} mit Begleitschreiben zur Gesamtplanung.`,
    kern: 'Das Gutachten lehnt pauschal ab, ohne konkrete Änderung zu nennen; der Gutachter soll konkrete Ergänzungen empfehlen. Zuerst kollegial nachfragen, welche Versorgung er für ausreichend hält, und die Einspruchsfrist sichern.',
    kurz: 'Gesamtplanung pauschal (Rückfrage)', belege: [...belegeGE('GE-ZE-GESAMTPLANUNG'), 'GA-ABLAUF-GUTACHTEN', 'F-GA-EINSPRUCH-ZE'], tags: ['vage'], schwer: 'mittel', zaehne: zs });
}

// ---------------------------------------------------------------- Gutachten-Text Zahnersatz (Vordruck 6b/6c)
const ERG_TXT = {
  befuerwortet: 'befürwortet',
  teilweise_befuerwortet: pickF(['teilweise befürwortet', 'gutachterlich teilweise befürwortet', 'mit Einschränkungen befürwortet']),
  nicht_befuerwortet: pickF(['nicht befürwortet', 'gutachterlich nicht befürwortet']),
};
function pickF(a) { return () => pick(a); }
function ergebnisZeile(e) {
  const t = typeof ERG_TXT[e] === 'function' ? ERG_TXT[e]() : ERG_TXT[e];
  return pick([
    `Ergebnis: Die geplante Versorgung wird ${t}.`,
    `Ergebnis der Begutachtung: ${t}`,
    `[ ] befürwortet  [${e === 'teilweise_befuerwortet' ? 'x' : ' '}] teilweise befürwortet  [${e === 'nicht_befuerwortet' ? 'x' : ' '}] nicht befürwortet`,
    `Gesamtbeurteilung: ${cap(t)}.`,
  ]);
}
const ANREDE_PRAXIS = ['Sehr geehrte Frau Kollegin, sehr geehrter Herr Kollege,', 'Sehr geehrte Damen und Herren,', 'Sehr geehrtes Praxisteam,'];
const ANREDE_PATIENT = ['Sehr geehrte Frau [Name],', 'Sehr geehrter Herr [Name],', 'Guten Tag [Name],', 'Sehr geehrte versicherte Person,'];
const GRUSS = ['Mit freundlichen Grüßen', 'Freundliche Grüße', 'Mit kollegialen Grüßen', 'Mit freundlichem Gruß'];
const GRUSS_KASSE = ['Mit freundlichen Grüßen', 'Freundliche Grüße', 'Mit freundlichem Gruß'];

function gutachtenText(ctx, teile, art) { // art: 'ZE' | 'PAR' | 'KFO' | 'KB'
  const gt = teile.filter((t) => t.begr);
  const nr = (arr) => (arr.length === 1 ? arr[0] : arr.map((x, i) => `${i + 1}. ${x}`).join('\n'));
  const L = [];
  const vordruck = { ZE: pick(['Vordruck 6b', 'Vordruck 6c', 'Vordruck 6c, Stellungnahme']), PAR: 'Stellungnahme zum PAR-Status', KFO: 'Stellungnahme zum kieferorthopädischen Behandlungsplan', KB: 'Stellungnahme zum Behandlungsplan Kieferbruch/Aufbissbehelf' }[art];
  const funktion = { ZE: 'Vertragsgutachter für Zahnersatz', PAR: 'Gutachter für Parodontalbehandlungen', KFO: 'Gutachter für Kieferorthopädie', KB: 'Gutachter für Kieferbruch und Aufbissbehelfe' }[art];
  const planName = { ZE: 'Heil- und Kostenplan', PAR: 'PAR-Status', KFO: 'Behandlungsplan', KB: 'Behandlungsplan' }[art];
  L.push(pick([`Gutachter ${GUTACHTER}, ${funktion} (${ctx.kzv})`, `${GUTACHTER} – ${funktion}, bestellt durch die ${ctx.kzv}`, `Zahnärztlicher Gutachter ${GUTACHTER}\n${funktion}, ${ctx.kzv}`]));
  L.push(pick([`An: ${ctx.absender}, Leistungsbereich Zahnmedizin`, `Auftraggeber: ${ctx.absender}`, `${ctx.absender} – Fachbereich Zahnersatz`]) + `\nDurchschrift: behandelnde Zahnarztpraxis`);
  L.push(`Datum: ${dstr(ctx.datum)}`);
  L.push(`${pick(['Gutachten', 'Gutachterliche Stellungnahme', 'Stellungnahme des Gutachters'])} zum ${planName} vom ${dstr(ctx.planDatum)} (${vordruck})\nVersicherte Person: [Name], Versichertennummer [Nummer]` + (art === 'ZE' ? `\nAntragsnummer: [Nummer]` : ''));
  L.push(planZeile(ctx, art));
  L.push(chance(0.6) ? `Untersuchung am ${dstr(plusTage(ctx.datum, -int(2, 12)))} in der Praxis des Gutachters.` : pick(['Begutachtung nach Aktenlage.', 'Beurteilung anhand der eingereichten Unterlagen.']));
  const bef = gt.map((t) => t.befund).filter(Boolean);
  if (bef.length) L.push(pick(['Befund des Gutachters:', 'Erhobener Befund:', 'Befund:']) + '\n' + bef.join('\n'));
  L.push(ergebnisZeile(ctx.ergebnis));
  L.push(pick(['Begründung:', 'Gutachterliche Begründung:', 'Zur Begründung:']) + '\n' + nr(gt.map((t) => t.begr)));
  const au = gt.map((t) => t.auflage).filter(Boolean);
  if (au.length) L.push(pick(['Empfehlungen und Auflagen:', 'Empfehlung des Gutachters:', 'Auflagen:', 'Vorschlag zur Änderung der Planung:']) + '\n' + nr(au));
  L.push(pick([
    'Gegen diese Stellungnahme können der Vertragszahnarzt oder die Krankenkasse binnen eines Monats nach Zugang Einspruch einlegen.',
    'Hinweis: Einspruch ist binnen eines Monats nach Zugang möglich.',
    'Für Rückfragen stehe ich kollegial zur Verfügung.',
    'Die Unterlagen gehen mit diesem Gutachten zurück.',
  ]));
  L.push(pick(GRUSS) + '\n' + pick([`Gutachter ${GUTACHTER}`, GUTACHTER, `${GUTACHTER} (Gutachter)`]));
  return L.join('\n\n');
}
function planZeile(ctx, art) {
  const P = ctx.P;
  if (art === 'ZE') {
    const fzt = P.festzuschuss_befunde.map((b) => `${b.befund} (${b.zaehne.length > 3 ? b.zaehne[0] + '–' + b.zaehne[b.zaehne.length - 1] : b.zaehne.join(', ')})`).join(', ');
    return pick(['Geplante Versorgung laut Plan: ', 'Gegenstand der Begutachtung: ', 'Beantragt ist: ']) + P.versorgung.join(', ') + '.' + (fzt ? ` ${pick(['Angesetzte Festzuschuss-Befunde', 'Befunde laut Plan', 'Festzuschüsse laut Antrag'])}: ${fzt}.` : '') + (chance(0.5) ? ` Bonus laut Antrag: ${P.bonus} %.` : '');
  }
  if (art === 'PAR') return `Diagnose laut Antrag: Parodontitis Stadium ${P.diagnose.stadium}, Grad ${P.diagnose.grad}; ${pick(['Röntgen', 'Röntgenaufnahme', 'OPG'])} vom ${dstr(new Date(P.roentgen.datum))}; ${pick(['geplant ist die Therapie an', 'beantragt für'])} ${Object.keys(P.zaehne).length} Zähnen${P.antrag ? ' (Antrag auf Verlängerung der UPT)' : ''}.`;
  if (art === 'KFO') return `Einstufung laut Plan: KIG ${P.angaben.kigGruppe}${P.angaben.kigGrad}; Alter bei Behandlungsbeginn ${P.alter_bei_beginn} Jahre; ${pick(['vorgelegt', 'beigefügt'])}: ${P.unterlagen.join(', ')}.`;
  return `Beantragt: BEMA ${P.positionen.map((p) => p.nr + ' (' + p.bezeichnung + ')').join(', ')}.`;
}
function eingebettet(g) { const b = g.split('\n\n').slice(3); b[b.length - 1] = `gez. Gutachter ${GUTACHTER}`; return b.join('\n\n'); }
function kassenAnschreiben(ctx, inhalt) {
  const L = [];
  L.push(ctx.absender + '\n' + pick(['Fachbereich Zahnersatz', 'Leistungsabteilung Zahnmedizin', 'Team Zahnersatz']));
  L.push(`Datum: ${dstr(ctx.datum)}`);
  const pn = { ZE: 'Heil- und Kostenplan', MG: 'Heil- und Kostenplan', PAR: 'PAR-Antrag', KFO: 'Kieferorthopädischer Behandlungsplan', KB: 'Behandlungsplan Aufbissbehelf' }[ctx.gruppe];
  L.push(pick([`${pn} vom ${dstr(ctx.planDatum)}, Antragsnummer [Nummer]`, `Ihr Antrag vom ${dstr(ctx.planDatum)} (${pn})`, `Betreff: ${pn} vom ${dstr(ctx.planDatum)}`]) + '\nVersicherte Person: [Name]');
  L.push(pick(ctx.adressat === 'patient' ? ANREDE_PATIENT : ANREDE_PRAXIS));
  L.push(inhalt);
  L.push(pick(GRUSS_KASSE) + '\n' + pick(['Ihre Krankenkasse', '[Sachbearbeitung]', 'Im Auftrag\n[Sachbearbeitung]']));
  return L.join('\n\n');
}
function briefZE(ctx, teile) {
  const q = teile.find((t) => t.quelle);
  if (q && q.quelle === 'kasse_frist') {
    return kassenAnschreiben(ctx, pick([
      `Ihr Heil- und Kostenplan vom ${dstr(ctx.planDatum)} liegt dem Gutachter zur Prüfung vor. Das Gutachten steht noch aus. Sobald es vorliegt, erhalten Sie unsere Entscheidung.`,
      `wir bestätigen den Eingang Ihres Heil- und Kostenplans vom ${dstr(ctx.planDatum)}. Die Begutachtung ist noch nicht abgeschlossen; wir bitten um Geduld.`,
      `zu Ihrem Antrag vom ${dstr(ctx.planDatum)} können wir noch nicht entscheiden, weil die gutachterliche Stellungnahme noch aussteht. Bitte beginnen Sie die Behandlung erst nach unserer Entscheidung.`,
    ]) + ' ' + pick([
      `Die geplante Versorgung (${ctx.P.versorgung.join(', ')}) wird derzeit geprüft.`,
      `Ihr Antrag betrifft ${ctx.P.versorgung.join(', ')}.`,
      `Gegenstand des Antrags: ${ctx.P.versorgung.join(', ')}.`,
    ]) + ' ' + pick([
      'Wir informieren Sie, sobald das Ergebnis vorliegt.',
      'Bitte sehen Sie bis dahin von Rückfragen ab.',
      'Ihre Zahnarztpraxis erhält eine Kopie unserer Entscheidung.',
    ]) + (ctx.fristWochen === 5 ? ` Wie bereits am ${dstr(plusTage(ctx.planDatum, 14))} mitgeteilt, haben wir ein Gutachten in Auftrag gegeben.` : ''));
  }
  if (q && q.quelle === 'kasse') {
    const t = teile.find((x) => x.quelle === 'kasse');
    return kassenAnschreiben(ctx, `${pick(['wir haben Ihren Heil- und Kostenplan geprüft.', 'Ihr Heil- und Kostenplan ist bei uns eingegangen und wurde bearbeitet.', 'die Prüfung Ihres Antrags auf Festzuschüsse ist abgeschlossen.'])} Die Festzuschüsse ${pick(['werden bewilligt', 'genehmigen wir'])} für die geplante Versorgung (${ctx.P.versorgung.join(', ')}). ${t.begr} ${pick(['Wir setzen daher den Festzuschuss mit 60 % an.', 'Der Festzuschuss beträgt deshalb 60 % (ohne Bonus).', `${t.auflage}`])} ${pick(['Sollten Sie einen Nachweis haben, reichen Sie ihn bitte ein.', 'Bitte legen Sie uns ein vollständiges Bonusheft vor, falls vorhanden.', 'Gegen diese Entscheidung können Sie innerhalb eines Monats Widerspruch einlegen.'])}`);
  }
  const g = gutachtenText(ctx, teile, 'ZE');
  if (ctx.layout === 0) return g;
  const vor = pick([
    `zu dem oben genannten Heil- und Kostenplan liegt uns das Gutachten vor. Wir übersenden Ihnen das Ergebnis.`,
    `der von uns beauftragte Gutachter hat den Heil- und Kostenplan geprüft. Seine Stellungnahme geben wir Ihnen nachfolgend zur Kenntnis.`,
    `wir haben den Heil- und Kostenplan begutachten lassen. Das Ergebnis lautet wie folgt:`,
  ]);
  return kassenAnschreiben(ctx, vor + '\n\n' + eingebettet(g) + '\n\n' + pick([
    'Wir bitten Sie, die Planung entsprechend anzupassen und einen neuen Heil- und Kostenplan einzureichen.',
    'Über den Festzuschuss entscheiden wir auf Grundlage dieses Gutachtens.',
    'Bitte besprechen Sie das weitere Vorgehen mit Ihrer Zahnarztpraxis.',
  ]));
}

// ---------------------------------------------------------------- PAR, KFO, KB
function parPlan(ctx, zs) {
  const P = { art: 'PAR', antragsnummer: '[Nummer]', datum: null, register_status: 'eingereicht', diagnose: { stadium: pick(['II', 'III', 'III', 'IV']), grad: pick(['A', 'B', 'B', 'C']) }, roentgen: { art: 'OPG', datum: null }, zaehne: {} };
  for (const z of zs) P.zaehne[Z(z)] = { st_max_mm: int(4, 7), lockerung: int(0, 2), furkation: z % 10 >= 6 ? int(0, 2) : 0, knochenabbau_prozent: int(20, 55) };
  return P;
}
const PAR = {};
const PAR_EINSPRUCH = ['F-GA-EINSPRUCH-PAR', 'T-GA-STELLUNGNAHME-GUTACHTER', 'T-GA-EINSPRUCH-OBERGUTACHTEN'];
function parEinspruch(ge, kern, o) { return teil({ ge: [ge], empf: 'einspruch_obergutachten', recht: 'nein', kern: kern + ` Vorgehen: ${pick(KOLLEGIAL)}, sonst binnen eines Monats nach Zugang Einspruch bei der KZBV.`, belege: [...belegeGE(ge), ...PAR_EINSPRUCH], ...o }); }
PAR['GE-PAR-KLASSIFIKATION'] = (ctx) => {
  ctx.P = parPlan(ctx, shuffle([16, 17, 26, 27, 36, 46, 31, 41, 13, 23]).slice(0, int(4, 7)));
  const st = ctx.P.diagnose.stadium; ctx.P.diagnose.stadium = st === 'II' ? 'III' : st;
  const g1 = { befund: '', begr: `Diagnose Stadium ${ctx.P.diagnose.stadium} Grad ${ctx.P.diagnose.grad} nicht nachvollziehbar; Knochenabbau bzw. Verhältnis zum Alter nicht angegeben.`, auflage: 'Angaben zum Knochenabbau (in Prozent und bezogen auf das Alter) ergänzen.' };
  if (chance(0.4)) {
    return teil({ ge: ['GE-PAR-KLASSIFIKATION'], empf: 'akzeptieren', recht: 'ja', ...g1, ergebnis: 'nicht_befuerwortet',
      kontext: 'Im PAR-Status Blatt 2 fehlt die Angabe des Knochenabbaus in Prozent; die Werte sind am Röntgenbild messbar, aber nicht eingetragen.',
      kern: 'Die Angaben zum Knochenabbau fehlen tatsächlich; ergänzen und nachreichen, kein Einspruch.', kurz: 'Klassifikation (Angaben ergänzen)', belege: belegeGE('GE-PAR-KLASSIFIKATION'), tags: ['par', 'klassifikation'], schwer: 'leicht' });
  }
  return parEinspruch('GE-PAR-KLASSIFIKATION', `Knochenabbau (${int(35, 60)} % am stärksten betroffenen Zahn), Quotient zum Alter, Sondierungstiefen und Furkation sind im PAR-Status dokumentiert und tragen die Einstufung.`, {
    ...g1, ergebnis: 'nicht_befuerwortet', kontext: 'PAR-Status Blatt 1 und 2 vollständig: Knochenabbau in Prozent, Quotient %/Alter, Diabetes mit HbA1c angegeben.', kurz: 'Klassifikation (Einspruch)', tags: ['par', 'klassifikation'], schwer: 'mittel' });
};
PAR['GE-PAR-ROENTGEN-ALT'] = (ctx) => {
  ctx.P = parPlan(ctx, shuffle([16, 26, 36, 46, 11, 21, 31, 41]).slice(0, int(4, 6)));
  const alt = chance(0.5); const mon = alt ? int(14, 20) : int(5, 10);
  ctx.P.roentgen.datum = iso(plusTage(ctx.planDatum, -mon * 30));
  const g1 = { befund: '', begr: 'Röntgenbefund nicht aktuell (älter als zwölf Monate).', auflage: 'Aktuelle auswertbare Aufnahmen nachreichen.' };
  if (alt) return teil({ ge: ['GE-PAR-ROENTGEN-ALT'], empf: 'akzeptieren', recht: 'ja', ergebnis: 'nicht_befuerwortet', ...g1, kontext: `Das OPG im Antrag ist ${mon} Monate alt; eine neuere Aufnahme gibt es nicht.`, kern: 'Die Aufnahme ist älter als zwölf Monate; bei rechtfertigender Indikation neue Aufnahme anfertigen und nachreichen, kein Einspruch.', kurz: 'Röntgen zu alt (berechtigt)', belege: belegeGE('GE-PAR-ROENTGEN-ALT'), tags: ['par', 'roentgen'], schwer: 'leicht' });
  return parEinspruch('GE-PAR-ROENTGEN-ALT', `Das OPG ist erst ${mon} Monate alt und auswertbar; die Zwölf-Monats-Regel ist eingehalten.`, { ...g1, ergebnis: 'nicht_befuerwortet', kontext: `OPG vom ${dstr(plusTage(ctx.planDatum, -mon * 30))} (${mon} Monate vor Antrag), Datum steht auf der Aufnahme.`, kurz: 'Röntgen (unberechtigt)', tags: ['par', 'roentgen'], schwer: 'leicht' });
};
PAR['GE-PAR-KEINE-BEHANDLUNGSBEDUERFTIGKEIT'] = (ctx) => {
  const zs = shuffle([16, 17, 26, 27, 36, 37, 46, 47]).slice(0, int(3, 5)); ctx.P = parPlan(ctx, zs);
  const g1 = { befund: 'Sondierungstiefen überwiegend unter 4 mm', begr: 'Behandlungsbedürftigkeit nach § 4 PAR-Richtlinie nicht gegeben.', auflage: 'Keine systematische PAR-Behandlung; Mundhygieneunterweisung.' };
  if (chance(0.35)) {
    for (const z of zs) ctx.P.zaehne[Z(z)].st_max_mm = 3;
    return teil({ ge: ['GE-PAR-KEINE-BEHANDLUNGSBEDUERFTIGKEIT'], empf: 'akzeptieren', recht: 'ja', ergebnis: 'nicht_befuerwortet', ...g1, kontext: 'Eigenes Messprotokoll: höchste Sondierungstiefe 3 mm, Blutung auf Sondieren an vielen Stellen.', kern: 'Ohne Sondierungstiefen ab 4 mm besteht keine Behandlungsbedürftigkeit nach § 4 PAR-Richtlinie; kein Einspruch, Gingivitis behandeln.', kurz: 'keine PAR-Bedürftigkeit (berechtigt)', belege: belegeGE('GE-PAR-KEINE-BEHANDLUNGSBEDUERFTIGKEIT'), tags: ['par'], schwer: 'leicht' });
  }
  return parEinspruch('GE-PAR-KEINE-BEHANDLUNGSBEDUERFTIGKEIT', `An ${liste(zs)} sind Sondierungstiefen ab 4 mm gemessen (mindestens zwei Stellen je Zahn); die Diagnose ist nach Klassifikation gestellt.`, { ...g1, ergebnis: 'nicht_befuerwortet', kontext: `Messprotokoll: Sondierungstiefen 5 bis 6 mm an ${liste(zs)}.`, kurz: 'Behandlungsbedürftigkeit (Einspruch)', tags: ['par'], schwer: 'mittel' });
};
PAR['GE-PAR-ZAHN-NICHT-ERHALTUNGSWUERDIG'] = (ctx) => {
  const zs = shuffle([16, 17, 26, 27, 36, 37, 46, 47]).slice(0, 5); ctx.P = parPlan(ctx, zs); const z = zs[0];
  const g1 = { befund: `${z}: Lockerung, Knochenabbau`, begr: `${z} nicht erhaltungswürdig (Knochenabbau über 75 %, Lockerung III).`, auflage: `${z} aus der Therapie nehmen.` };
  if (chance(0.5)) {
    Object.assign(ctx.P.zaehne[Z(z)], { lockerung: 3, knochenabbau_prozent: int(78, 90), furkation: 3 });
    return teil({ ge: ['GE-PAR-ZAHN-NICHT-ERHALTUNGSWUERDIG'], ga: ['GA-PAR-ZAHN-NICHT-ERHALT'],
      ops: ops('GA-PAR-ZAHN-NICHT-ERHALT', { zahn: Z(z) }).map((o) => (o.op === 'zahn' ? { ...o, offen: 'Wert für zahnstatus laut PAR-Plan vor Anwendung prüfen (Bedeutung der Werte 0–6 ungeprüft)' } : o)),
      empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ergebnis: 'teilweise_befuerwortet', ...g1,
      kontext: `Eigener Befund ${z}: Knochenabbau über 75 %, Lockerungsgrad III, Furkation Grad III.`,
      kern: `Die Kriterien der PAR-Richtlinie (über 75 % Knochenabbau bzw. Furkation III mit Lockerungsgrad III) sind an ${z} erfüllt; Auflage übernehmen, ${z} aus der Therapie nehmen und den zahnstatus erst nach Prüfung der Wertebedeutung setzen.`,
      kurz: `${z} nicht erhaltungswürdig (berechtigt)`, belege: [...belegeGE('GE-PAR-ZAHN-NICHT-ERHALTUNGSWUERDIG'), ...belegeGA('GA-PAR-ZAHN-NICHT-ERHALT')], tags: ['par', 'erhaltungswuerdigkeit'], schwer: 'mittel' });
  }
  Object.assign(ctx.P.zaehne[Z(z)], { lockerung: 1, knochenabbau_prozent: int(40, 55), furkation: 1 });
  return parEinspruch('GE-PAR-ZAHN-NICHT-ERHALTUNGSWUERDIG', `An ${z} liegen weder über 75 % Knochenabbau noch Furkation III mit Lockerungsgrad III vor; die Regel „in der Regel Entfernung“ ist nicht erfüllt.`, { ...g1, ergebnis: 'teilweise_befuerwortet', kontext: `Befund ${z}: Knochenabbau ${ctx.P.zaehne[Z(z)].knochenabbau_prozent} %, Lockerungsgrad I, Furkation Grad I; ${z} ist Pfeiler einer geplanten Brücke.`, kurz: `${z} (unberechtigt)`, tags: ['par', 'erhaltungswuerdigkeit'], schwer: 'mittel' });
};
PAR['GE-PAR-UPT-VERLAENGERUNG'] = (ctx) => {
  ctx.P = parPlan(ctx, shuffle([16, 26, 36, 46, 17, 27]).slice(0, 4)); ctx.P.antrag = 'UPT-Verlängerung';
  const g1 = { befund: '', begr: pick(['Verlängerung der UPT zahnmedizinisch nicht erforderlich.', 'Dokumentation UPT g bzw. UPT d fehlt.']), auflage: 'Verlängerung nicht befürwortet.' };
  if (chance(0.4)) return teil({ ge: ['GE-PAR-UPT-VERLAENGERUNG'], empf: 'akzeptieren', recht: 'ja', ergebnis: 'nicht_befuerwortet', ...g1, kontext: 'Die erneute Untersuchung (UPT g) ist nicht dokumentiert; Taschen stabil unter 4 mm.', kern: 'Ohne Dokumentation der erneuten Untersuchung und bei stabilen Befunden ist die Verlängerung nicht zu begründen; kein Einspruch.', kurz: 'UPT-Verlängerung (berechtigt)', belege: belegeGE('GE-PAR-UPT-VERLAENGERUNG'), tags: ['par', 'upt'], schwer: 'mittel' });
  return parEinspruch('GE-PAR-UPT-VERLAENGERUNG', 'Die Erforderlichkeit ergibt sich aus persistierenden Taschen von 5 bis 6 mm mit Blutung; UPT g und UPT d sind dokumentiert.', { ...g1, ergebnis: 'nicht_befuerwortet', kontext: 'UPT g und UPT d dokumentiert; persistierende Taschen 5–6 mm an mehreren Molaren.', kurz: 'UPT-Verlängerung (Einspruch)', tags: ['par', 'upt'], schwer: 'mittel' });
};
PAR['GE-PAR-MITWIRKUNG'] = (ctx) => {
  ctx.P = parPlan(ctx, shuffle([16, 26, 36, 46, 11, 21]).slice(0, 5));
  return parEinspruch('GE-PAR-MITWIRKUNG', 'Die Mundhygieneunterweisung ist nach PAR-Richtlinie Teil der Therapie im Zusammenhang mit der AIT und keine Vorbedingung; überstehende Ränder werden im zeitlichen Zusammenhang geglättet.', {
    ergebnis: 'nicht_befuerwortet', befund: 'Plaque generalisiert, überstehende Füllungsränder', begr: pick(['Vor systematischer PAR Mundhygiene verbessern.', 'Vor systematischer PAR überstehende Ränder entfernen und Mundhygiene verbessern.']), auflage: 'Neuer Antrag nach Vorbehandlung.',
    kontext: 'Behandlungsablauf: Unterweisung und Glätten der Ränder sind in der AIT-Sitzung eingeplant.', kurz: 'Mitwirkung (Einspruch)', tags: ['par'], schwer: 'mittel' });
};
function vagePAR(ctx) {
  ctx.P = parPlan(ctx, shuffle([16, 26, 36, 46]).slice(0, 4));
  return teil({ ge: [], empf: 'rueckfrage', recht: 'offen', ergebnis: 'nicht_befuerwortet', befund: '', begr: 'Unterlagen unvollständig; Beurteilung nicht möglich.', auflage: 'Vollständige Unterlagen vorlegen.',
    kontext: 'Nach Ansicht der Praxis waren PAR-Status, Röntgenbild und Anamnese vollständig beigefügt.', kern: 'Das Gutachten nennt nicht, welche Unterlage fehlt; zuerst beim Gutachter nachfragen, welche Unterlage gemeint ist, und die Einspruchsfrist von einem Monat sichern.', kurz: 'unklar (Rückfrage)', belege: ['T-GA-STELLUNGNAHME-GUTACHTER', 'F-GA-EINSPRUCH-PAR'], tags: ['vage', 'par'], schwer: 'mittel' });
}

const KFO = {};
const KFO_EINSPRUCH = ['F-GA-EINSPRUCH-KFO', 'T-GA-STELLUNGNAHME-GUTACHTER', 'T-GA-EINSPRUCH-OBERGUTACHTEN'];
function kfoPlan(gruppe, grad, mm, alter) { return { art: 'KFO', antragsnummer: '[Nummer]', datum: null, register_status: 'eingereicht', angaben: { kigGruppe: gruppe, kigGrad: grad }, messwerte: { [gruppe === 'D' ? 'overjet_mm' : gruppe === 'E' ? 'engstand_mm' : 'messwert_mm']: mm }, alter_bei_beginn: alter, unterlagen: ['Modelle', 'OPG', 'Fotos'] }; }
KFO['GE-KFO-KIG-EINSTUFUNG'] = (ctx) => {
  const vari = pick(['drei', 'zwei', 'falsch', 'falsch']);
  const mm = vari === 'falsch' ? int(70, 85) / 10 : vari === 'drei' ? int(41, 59) / 10 : int(31, 39) / 10;
  ctx.P = kfoPlan('D', 4, vari === 'falsch' ? mm : 6.5, int(10, 14));
  const neu = vari === 'zwei' ? 2 : 3;
  const g1 = { befund: `Overjet am Modell ${String(mm).replace('.', ',')} mm`, begr: `Einstufung KIG D4 nicht nachvollziehbar; D${neu}.`, auflage: `Einstufung KIG D${neu}.` };
  if (vari === 'falsch') return teil({ ge: ['GE-KFO-KIG-EINSTUFUNG'], empf: 'einspruch_obergutachten', recht: 'nein', ergebnis: 'nicht_befuerwortet', ...g1, befund: 'Overjet nach Modell unter 6 mm',
    kontext: `Eigenes Messprotokoll: Overjet ${String(mm).replace('.', ',')} mm am Modell, Fernröntgen bestätigt.`, kern: `Die Messwerte tragen KIG D4 (Overjet ${String(mm).replace('.', ',')} mm); bei Streit über die Einstufung muss die Kasse auf Antrag ein Gutachten einholen. Messprotokoll vorlegen und binnen eines Monats Einspruch bei der KZBV.`, kurz: 'KIG (Einspruch)', belege: [...belegeGE('GE-KFO-KIG-EINSTUFUNG'), ...KFO_EINSPRUCH], tags: ['kfo', 'kig'], schwer: 'mittel' });
  return teil({ ge: ['GE-KFO-KIG-EINSTUFUNG'], ga: ['GA-KFO-KIG-NIEDRIGER'], ops: ops('GA-KFO-KIG-NIEDRIGER', { grad: neu, gruppe: 'D' }), empf: neu < 3 ? 'patient_informieren' : 'neuer_antrag_mit_aenderungen', recht: 'ja', ergebnis: neu < 3 ? 'nicht_befuerwortet' : 'teilweise_befuerwortet', ...g1,
    kontext: `Nachmessung in der Praxis: Overjet ${String(mm).replace('.', ',')} mm; die Einstufung D4 beruhte auf einem Übertragungsfehler.`,
    kern: neu < 3 ? `Bei ${String(mm).replace('.', ',')} mm Overjet liegt nur KIG D2 vor; Kassenleistung erst ab Grad 3. Einstufung übernehmen und Patient bzw. Eltern informieren, dass die Behandlung privat zu tragen wäre.` : `Bei ${String(mm).replace('.', ',')} mm Overjet ist KIG D3 richtig; die Behandlung bleibt Kassenleistung. Einstufung auf D3 ändern und den Plan neu einreichen.`,
    kurz: `KIG D${neu} (berechtigt)`, belege: [...belegeGE('GE-KFO-KIG-EINSTUFUNG'), ...belegeGA('GA-KFO-KIG-NIEDRIGER')], tags: ['kfo', 'kig'], schwer: 'mittel' });
};
KFO['GE-KFO-ERWACHSENER'] = (ctx) => {
  ctx.P = kfoPlan('M', 5, 5.0, int(19, 34));
  const g1 = { befund: '', begr: 'Versicherte Person bei Behandlungsbeginn volljährig; keine schwere Kieferanomalie mit kombiniert kieferchirurgischer Behandlung.', auflage: 'Kostenübernahme nicht befürwortet.' };
  if (chance(0.5)) return teil({ ge: ['GE-KFO-ERWACHSENER'], empf: 'patient_informieren', recht: 'ja', ergebnis: 'nicht_befuerwortet', ...g1, kontext: 'Eine kieferchirurgische Operation ist nicht geplant; die Fehlstellung ist rein dental.', kern: 'Bei Erwachsenen zahlt die Kasse KFO nur bei schwerer Kieferanomalie mit kombiniert kieferchirurgischer Behandlung; die liegt nicht vor. Den Patienten informieren.', kurz: 'Erwachsener (berechtigt)', belege: belegeGE('GE-KFO-ERWACHSENER'), tags: ['kfo', 'erwachsener'], schwer: 'leicht', wer: 'Praxis' });
  return teil({ ge: ['GE-KFO-ERWACHSENER'], empf: 'einspruch_obergutachten', recht: 'nein', ergebnis: 'nicht_befuerwortet', ...g1, kontext: 'Skelettale Klasse III mit geplanter Umstellungsosteotomie; Stellungnahme der Kieferchirurgie liegt vor.', kern: 'Es liegt eine schwere Kieferanomalie vor, die kombiniert kieferchirurgisch-kieferorthopädisch behandelt wird; die kieferchirurgische Planung vorlegen und binnen eines Monats Einspruch bei der KZBV.', kurz: 'Erwachsener (Einspruch)', belege: [...belegeGE('GE-KFO-ERWACHSENER'), ...KFO_EINSPRUCH], tags: ['kfo', 'erwachsener'], schwer: 'mittel' });
};
KFO['GE-KFO-UNTERLAGEN'] = (ctx) => {
  ctx.P = kfoPlan('D', 4, 6.5, int(9, 13)); const was = pick(['Fernröntgenseitenbild mit Auswertung', 'Fotos (extra- und intraoral)', 'Modelle']);
  ctx.P.unterlagen = ctx.P.unterlagen.filter((u) => !was.startsWith(u.slice(0, 4)));
  return teil({ ge: ['GE-KFO-UNTERLAGEN'], ga: ['GA-KFO-UNTERLAGEN'], ops: ops('GA-KFO-UNTERLAGEN', { was }), empf: 'akzeptieren', recht: 'ja', ergebnis: 'nicht_befuerwortet',
    befund: '', begr: `${was} fehlt; Beurteilung nicht möglich.`, auflage: `${was} nachreichen.`, kontext: `${was} liegt in der Praxis vor, wurde aber nicht mitgeschickt.`,
    kern: `Die Unterlage fehlt tatsächlich; ${was} unverzüglich nachreichen, kein Einspruch.`, kurz: 'KFO-Unterlagen nachreichen', belege: [...belegeGE('GE-KFO-UNTERLAGEN'), ...belegeGA('GA-KFO-UNTERLAGEN')], tags: ['kfo', 'unterlagen'], schwer: 'leicht' });
};
function vageKFO(ctx) {
  ctx.P = kfoPlan('E', 4, 5.5, 11);
  return teil({ ge: [], empf: 'rueckfrage', recht: 'offen', ergebnis: 'nicht_befuerwortet', befund: '', begr: 'Behandlungsplan in dieser Form nicht befürwortet.', auflage: 'Überarbeiten.', kontext: 'Plan, Einstufung E4 und Unterlagen sind aus Sicht der Praxis vollständig.', kern: 'Das Gutachten nennt weder Grund noch konkrete Änderung; beim Gutachter nachfragen und die Einspruchsfrist von einem Monat sichern.', kurz: 'unklar (Rückfrage)', belege: ['T-GA-STELLUNGNAHME-GUTACHTER', 'F-GA-EINSPRUCH-KFO'], tags: ['vage', 'kfo'], schwer: 'mittel' });
}
const KB = {};
KB['GE-KB-AUFBISSBEHELF'] = (ctx) => {
  // BEMA: K1 = Aufbissbehelf mit adjustierter Oberfläche, K2 = ohne adjustierte Oberfläche
  ctx.P = { art: 'KB', antragsnummer: '[Nummer]', datum: null, register_status: 'eingereicht', positionen: [{ ebene: 'BEMA', nr: 'K1', anzahl: 1, bezeichnung: 'Aufbissbehelf mit adjustierter Oberfläche' }] };
  const g1 = { befund: '', begr: 'Indikation für einen adjustierten Aufbissbehelf nicht belegt.', auflage: 'Statt K1 (mit adjustierter Oberfläche) nur K2 (ohne adjustierte Oberfläche) befürwortet.' };
  if (chance(0.45)) return teil({ ge: ['GE-KB-AUFBISSBEHELF'], ga: ['GA-KB-LEISTUNG-TAUSCH'], ops: ops('GA-KB-LEISTUNG-TAUSCH', { nr_alt: 'K1', nr_neu: 'K2' }), empf: 'neuer_antrag_mit_aenderungen', recht: 'ja', ergebnis: 'teilweise_befuerwortet', ...g1,
    kontext: 'Dokumentiert ist nur nächtliches Knirschen ohne Kiefergelenk- oder Muskelbefund; ein Funktionsbefund fehlt.', kern: 'Ohne dokumentierte Kiefergelenkstörung oder Myoarthropathie trägt der Befund den adjustierten Behelf nicht; Auflage übernehmen (K1 durch K2 ersetzen) und den Plan neu einreichen.', kurz: 'Aufbissbehelf (berechtigt)', belege: [...belegeGE('GE-KB-AUFBISSBEHELF'), ...belegeGA('GA-KB-LEISTUNG-TAUSCH')], tags: ['kb'], schwer: 'mittel' });
  return teil({ ge: ['GE-KB-AUFBISSBEHELF'], empf: 'einspruch_obergutachten', recht: 'nein', ergebnis: 'teilweise_befuerwortet', ...g1,
    kontext: 'Klinischer Funktionsbefund: Schmerz im Kiefergelenk rechts, eingeschränkte Mundöffnung 32 mm, Knacken; Diagnose Myoarthropathie.', kern: 'Die Kiefergelenkstörung ist klinisch befundet; der adjustierte Aufbissbehelf ist angezeigt. Befund vorlegen und kollegial klären, sonst Einspruch auf dem landesrechtlich geregelten Weg.', kurz: 'Aufbissbehelf (Einspruch)', belege: [...belegeGE('GE-KB-AUFBISSBEHELF'), 'T-GA-STELLUNGNAHME-GUTACHTER'], tags: ['kb'], schwer: 'mittel' });
};

function briefKurz(ctx, teile, art) {
  const g = gutachtenText(ctx, teile, art);
  if (ctx.layout === 0) return g;
  return kassenAnschreiben(ctx, pick(['anbei erhalten Sie die gutachterliche Stellungnahme zu Ihrem Plan.', 'der Gutachter hat Stellung genommen. Das Ergebnis geben wir Ihnen weiter.', 'zu dem eingereichten Plan liegt die Stellungnahme des Gutachters vor:']) + '\n\n' + eingebettet(g));
}

// ---------------------------------------------------------------- Mängelgutachten (GKV) und private Mängelvorwürfe
const MG = {};
function mgPlan(ctx) {
  const sp = pick([[34, 35, 36], [44, 45, 46], [14, 15, 16], [24, 25, 26]]);
  const P = { art: 'HKP', antragsnummer: '[Nummer]', register_status: 'abgerechnet', eingliederung: null, zaehne: {}, festzuschuss_befunde: [], versorgung: [`Brücke ${spanne(sp)}`] };
  setz(P, sp[0], 'ww', 'K'); setz(P, sp[1], 'f', 'B'); setz(P, sp[2], 'kw', 'K'); fz(P, '2.1', sp);
  ctx.sp = sp; return P;
}
const MG_BELEGE = ['T-MG-EINSPRUCH-BEGRUENDUNG', 'T-GA-EINSPRUCH-OBERGUTACHTEN', 'F-GA-OBERGUTACHTEN-KOSTEN'];
function mgEinspruch(ge, kern, o) { return teil({ ge: [ge], empf: 'einspruch_obergutachten', recht: 'nein', kern: kern + ' Binnen eines Monats nach Zugang begründeten Einspruch bei der KZV einlegen (Obergutachten).', belege: [...belegeGE(ge), ...MG_BELEGE], ...o }); }
function mgNachbesserung(ge, recht, kern, o) { return teil({ ge: [ge], empf: 'nachbesserung_anbieten', recht, kern, belege: [...belegeGE(ge), 'T-MG-NACHBESSERUNG-ANGEBOT', 'F-MG-NACHBESSERUNG-REGRESS'], ...o }); }
MG['GE-MG-FRIST-ABGELAUFEN'] = (ctx) => {
  ctx.P = mgPlan(ctx); const monate = int(26, 34); const ein = plusTage(ctx.datum, -monate * 30 - int(20, 40)); ctx.P.eingliederung = iso(ein);
  const auftrag = plusTage(ctx.datum, -int(20, 40));
  return mgEinspruch('GE-MG-FRIST-ABGELAUFEN', `Die Brücke ${spanne(ctx.sp)} wurde am ${dstr(ein)} eingegliedert; der Gutachtenauftrag vom ${dstr(auftrag)} liegt nach Ablauf von 24 Monaten (Regelversorgung). Die Kasse kann daraus keine Ansprüche mehr herleiten; die Gewähr gegenüber dem Patienten bleibt unberührt.`, {
    befund: `Randspalt an ${ctx.sp[2]}`, begr: `Randspalt/Sekundärkaries an ${ctx.sp[2]}; Ausführungsmangel.`, auflage: `Neuanfertigung der Brücke ${spanne(ctx.sp)} erforderlich.`, mg: { auftrag },
    kontext: `Eingliederung am ${dstr(ein)} laut Kartei und Abrechnung; Regelversorgung. Auftrag an den Gutachter vom ${dstr(auftrag)}.`, kurz: 'Frist abgelaufen (Einspruch)', tags: ['maengel', 'frist'], schwer: 'mittel' });
};
MG['GE-MG-NICHT-BENACHRICHTIGT'] = (ctx) => {
  ctx.P = mgPlan(ctx); const ein = plusTage(ctx.datum, -int(200, 500)); ctx.P.eingliederung = iso(ein);
  const g1 = { befund: `Okklusionsstörung und Randspalt an ${ctx.sp[0]}`, begr: `Mängel an der Brücke ${spanne(ctx.sp)} festgestellt (Randspalt an ${ctx.sp[0]}).`, auflage: 'Nachbesserung bzw. Neuanfertigung erforderlich.' };
  if (chance(0.4)) return mgNachbesserung('GE-MG-NICHT-BENACHRICHTIGT', 'ja', `Die Praxis wurde laut Posteingangsbuch ordnungsgemäß über Begutachtung und Termin informiert; der Verfahrenseinwand trägt nicht. Den festgestellten Randspalt kostenfrei nachbessern und dem Patienten schriftlich anbieten.`, { ...g1, kontext: `Posteingangsbuch: Benachrichtigung der Kasse am ${dstr(plusTage(ctx.datum, -int(30, 50)))}, Terminmitteilung des Gutachters am ${dstr(plusTage(ctx.datum, -int(15, 25)))}. Randspalt an ${ctx.sp[0]} ist auch nach eigenem Befund vorhanden.`, kurz: 'benachrichtigt (Nachbesserung)', tags: ['maengel', 'verfahren'], schwer: 'mittel' });
  return mgEinspruch('GE-MG-NICHT-BENACHRICHTIGT', 'Die Praxis wurde weder von der Kasse über die Begutachtung noch vom Gutachter über den Untersuchungstermin unterrichtet und konnte ihr Teilnahmerecht nicht ausüben.', { ...g1, kontext: 'Im Posteingangsbuch findet sich keine Mitteilung der Kasse und kein Terminschreiben des Gutachters.', kurz: 'nicht benachrichtigt (Einspruch)', tags: ['maengel', 'verfahren'], schwer: 'mittel' });
};
MG['GE-MG-URSACHE-NICHT-MANGEL'] = (ctx) => {
  ctx.P = mgPlan(ctx); const ein = plusTage(ctx.datum, -int(250, 600)); ctx.P.eingliederung = iso(ein);
  const z = ctx.sp[2]; const was = pick(['Keramikabplatzung', 'Sekundärkaries', 'Fraktur der Verblendung']);
  const g1 = { befund: `${was} an ${z}`, begr: `${was} an ${z}; Ausführungsmangel.`, auflage: `Erneuerung des Brückenankers ${z} zulasten der Praxis.` };
  if (chance(0.45)) return mgNachbesserung('GE-MG-URSACHE-NICHT-MANGEL', 'ja', `Die Eingliederungsfotos zeigen bereits einen Randspalt an ${z}; der Mangel geht auf die Ausführung zurück. Kein Einspruch, sondern kostenfreie Nachbesserung schriftlich anbieten.`, { ...g1, kontext: `Foto bei Eingliederung zeigt einen Randspalt an ${z}; Recall regelmäßig wahrgenommen.`, kurz: 'Ausführungsmangel (Nachbesserung)', tags: ['maengel'], schwer: 'mittel' });
  const ursache = pick(['Bruxismus mit Schliffacetten, Aufbissschiene empfohlen und abgelehnt (Karteivermerk)', 'drei versäumte Recall-Termine und dokumentiert unzureichende Mundhygiene', 'Sturz mit Frontzahntrauma acht Monate nach Eingliederung']);
  return mgEinspruch('GE-MG-URSACHE-NICHT-MANGEL', `Die Ursache liegt nicht in der Ausführung, sondern in ${ursache}; ein Regress setzt eine schuldhafte Pflichtverletzung voraus.`, { ...g1, kontext: `Kartei: ${ursache}. Randschluss bei Eingliederung mit Foto dokumentiert.`, kurz: 'Ursache kein Mangel (Einspruch)', tags: ['maengel', 'ursache'], schwer: 'schwer' });
};
MG['GE-MG-NEUANFERTIGUNG-STATT-NACHBESSERUNG'] = (ctx) => {
  ctx.P = mgPlan(ctx); ctx.P.eingliederung = iso(plusTage(ctx.datum, -int(60, 300)));
  const g1 = { befund: `Brücke ${spanne(ctx.sp)}: ${pick(['Frühkontakt', 'Zementfuge offen', 'Prothesensattel ohne Auflage'])}`, begr: 'Zahnersatz mangelhaft.', auflage: `Neuanfertigung der Brücke ${spanne(ctx.sp)} erforderlich.` };
  if (chance(0.5)) return mgNachbesserung('GE-MG-NEUANFERTIGUNG-STATT-NACHBESSERUNG', 'teilweise', 'Der Mangel ist durch Einschleifen bzw. Rezementieren behebbar; eine Neuanfertigung ist nicht nötig. Kostenfreie Nachbesserung schriftlich anbieten und zur Neuanfertigung kollegial Stellung nehmen.', { ...g1, kontext: 'Eigene Nachkontrolle: Frühkontakt und offene Zementfuge, Gerüst passgenau.', kurz: 'Nachbesserung statt Neuanfertigung', tags: ['maengel'], schwer: 'mittel' });
  return mgNachbesserung('GE-MG-NEUANFERTIGUNG-STATT-NACHBESSERUNG', 'ja', 'Das Gerüst passt nicht und ist nicht korrigierbar; die Neuanfertigung ist berechtigt. Innerhalb der Gewähr hat die Praxis zunächst das Recht, selbst neu anzufertigen: Neuanfertigung kostenfrei anbieten.', { ...g1, auflage: `Neuanfertigung der Brücke ${spanne(ctx.sp)}; Passungenauigkeit des Gerüsts.`, kontext: 'Eigene Kontrolle: Gerüst kippelt, Randspalt umlaufend über 0,2 mm.', kurz: 'Neuanfertigung (berechtigt, selbst anbieten)', tags: ['maengel'], schwer: 'mittel' });
};
MG['GE-MG-REGRESS-OHNE-NACHBESSERUNG'] = (ctx) => {
  ctx.P = mgPlan(ctx); ctx.P.eingliederung = iso(plusTage(ctx.datum, -int(150, 500)));
  const g1 = { quelle: 'regress', befund: '', begr: pick(['Die prothetische Leistung war nach dem Gutachten mangelhaft.', 'Grund ist die mangelhafte prothetische Leistung.']), auflage: '' };
  if (chance(0.35)) return teil({ ge: ['GE-MG-REGRESS-OHNE-NACHBESSERUNG'], empf: 'akzeptieren', recht: 'ja', ...g1, kontext: 'Drei Nachbesserungsversuche sind gescheitert; der Patient hat die Behandlung abgebrochen und ist zu einer anderen Praxis gewechselt.', kern: 'Nach mehreren gescheiterten Nachbesserungen ist eine weitere Nachbesserung unzumutbar; der Regress ist dem Grunde nach berechtigt. Die Höhe prüfen, kein Einspruch aus diesem Grund.', kurz: 'Regress nach gescheiterter Nachbesserung', belege: [...belegeGE('GE-MG-REGRESS-OHNE-NACHBESSERUNG'), 'F-MG-NACHBESSERUNG-REGRESS'], tags: ['maengel', 'regress'], schwer: 'schwer' });
  return mgNachbesserung('GE-MG-REGRESS-OHNE-NACHBESSERUNG', 'nein', 'Der Praxis wurde keine Gelegenheit zur Nachbesserung gegeben, obwohl sie zumutbar ist; ohne Unmöglichkeit oder Unzumutbarkeit ist der Regress unbegründet. Nachbesserung schriftlich anbieten und dem Regress mit diesem Angebot widersprechen.', { ...g1, kontext: 'Der Patient hat keinen Mangel gemeldet; ein Nachbesserungstermin wurde nie angefragt. Vertrauensverhältnis ungestört.', kurz: 'Regress ohne Nachbesserung', tags: ['maengel', 'regress'], schwer: 'mittel' });
};
MG['GE-MG-OKKLUSION'] = (ctx) => {
  ctx.P = mgPlan(ctx); ctx.P.eingliederung = iso(plusTage(ctx.datum, -int(30, 200))); const z = ctx.sp[0];
  return mgNachbesserung('GE-MG-OKKLUSION', 'ja', `Die Okklusionsstörung an ${z} geht auf die Ausführung zurück und ist durch Einschleifen behebbar; kostenfreie Nachbesserung anbieten.`, { befund: `Frühkontakt an ${z}`, begr: `Okklusionsstörung an ${z}; Ausführungsmangel.`, auflage: 'Korrektur der Okklusion.', kontext: `Nach Eingliederung keine Kontrolle wahrgenommen; Frühkontakt an ${z} bestätigt.`, kurz: 'Okklusion (Nachbesserung)', tags: ['maengel', 'okklusion'], schwer: 'leicht' });
};
MG['GE-MG-LABORFEHLER'] = (ctx) => {
  ctx.P = mgPlan(ctx); ctx.P.eingliederung = iso(plusTage(ctx.datum, -int(30, 200)));
  return mgNachbesserung('GE-MG-LABORFEHLER', 'ja', 'Gegenüber Kasse und Patient haftet die Praxis auch für Laborfehler; kostenfrei nachbessern bzw. neu anfertigen und den Rückgriff beim Labor intern klären.', { befund: 'Gerüst passt nicht spannungsfrei', begr: 'Passungenauigkeit der Gerüstkonstruktion.', auflage: `Neuanfertigung des Gerüsts der Brücke ${spanne(ctx.sp)}.`, kontext: 'Laborauftrag und Lieferschein vorhanden; das Labor räumt einen Fehler bei der Modellherstellung ein.', kurz: 'Laborfehler (Nachbesserung)', tags: ['maengel', 'labor'], schwer: 'leicht' });
};
function briefMG(ctx, teile) {
  const t = teile[0];
  if (t.quelle === 'regress') {
    return kassenAnschreiben(ctx, `${pick(['nach Abschluss des Mängelverfahrens', 'aufgrund des Mängelgutachtens', 'nach Prüfung der prothetischen Versorgung'])} zur Brücke ${spanne(ctx.sp)} (eingegliedert am ${dstr(new Date(ctx.P.eingliederung))}) ${pick(['machen wir eine Rückforderung des Festzuschusses geltend', 'fordern wir den gezahlten Festzuschuss zurück'])}. ${t.begr} ${pick(['Die Verrechnung erfolgt über die KZV.', 'Wir haben die KZV um Festsetzung gebeten.'])} ${pick(['Der Gutachter hat Mängel festgestellt.', 'Die Mängel sind gutachterlich bestätigt.'])} Die versicherte Person hatte sich über ${pick(['Druckstellen und Beschwerden beim Kauen', 'einen gelockerten Brückenanker', 'Schmerzen an der Brücke'])} beschwert. ${pick(['Den Betrag von ' + int(300, 900) + ' Euro machen wir gegenüber der KZV geltend.', 'Die Höhe der Rückforderung teilen wir nach Festsetzung mit.'])} ${pick(['Für Rückfragen stehen wir zur Verfügung.', 'Bitte nehmen Sie innerhalb von vier Wochen Stellung.'])}`);
  }
  const L = [];
  L.push(pick([`Gutachter ${GUTACHTER}, Mängelgutachter (${ctx.kzv})`, `${GUTACHTER} – Gutachter für Zahnersatz, ${ctx.kzv}`]));
  L.push(`Auftraggeber: ${ctx.absender}` + (t.mg ? `, Auftrag vom ${dstr(t.mg.auftrag)}` : ''));
  L.push(`Datum: ${dstr(ctx.datum)}`);
  L.push(`${pick(['Mängelgutachten', 'Gutachten zu vermuteten Mängeln am Zahnersatz', 'Gutachten über die ausgeführte prothetische Versorgung'])}\nVersicherte Person: [Name]\nVersorgung: ${ctx.P.versorgung.join(', ')}, eingegliedert am ${dstr(new Date(ctx.P.eingliederung))}`);
  L.push(`${pick(['Anlass', 'Auftrag', 'Fragestellung'])}: ${pick(['Beschwerden der versicherten Person über', 'Die Krankenkasse vermutet Mängel wegen', 'Die versicherte Person klagt über'])} ${pick(['Druckstellen und Schmerzen beim Kauen', 'ein Fremdkörpergefühl an der Brücke', 'Schmerzen beim Aufbeißen', 'einen sichtbaren Spalt am Kronenrand'])}. ${pick(['Vorliegende Unterlagen: Heil- und Kostenplan, Abrechnung, Röntgenbild.', 'Ausgewertet wurden Heil- und Kostenplan und Röntgenaufnahmen.', 'Unterlagen der Praxis lagen vor.'])}
Untersuchung am ${dstr(plusTage(ctx.datum, -int(3, 14)))}.`);
  L.push(pick(['Befund:', 'Klinischer Befund:']) + '\n' + t.befund);
  L.push(pick(['Beurteilung:', 'Gutachterliche Beurteilung:']) + '\n' + t.begr);
  L.push(pick(['Ergebnis:', 'Empfehlung:']) + '\n' + t.auflage);
  L.push(pick(['Gegen dieses Gutachten ist binnen eines Monats nach Zugang der Einspruch möglich.', 'Eine Durchschrift erhält die behandelnde Praxis.', 'Die Krankenkasse entscheidet über das weitere Vorgehen.']));
  L.push(pick(GRUSS) + '\n' + GUTACHTER);
  return L.join('\n\n');
}
const MGP = {};
function mgpPlan(ctx) { const P = mgPlan(ctx); P.art = 'Privatplan'; P.festzuschuss_befunde = []; P.register_status = 'abgerechnet'; P.honorar_eur = int(2400, 4800); return P; }
MGP['GE-MGP-HONORAR-ZURUECK'] = (ctx) => {
  ctx.P = mgpPlan(ctx); ctx.P.eingliederung = iso(plusTage(ctx.datum, -int(60, 300)));
  const recht = chance(0.35);
  return teil({ ge: ['GE-MGP-HONORAR-ZURUECK'], empf: 'nachbesserung_anbieten', recht: recht ? 'teilweise' : 'nein', quelle: 'privat',
    befund: `Randspalt an ${ctx.sp[0]}`, begr: 'Versorgung fehlerhaft und unbrauchbar.', auflage: `Rückzahlung des Honorars für die Brücke ${spanne(ctx.sp)}.`,
    kontext: recht ? `Randspalt an ${ctx.sp[0]} auch nach eigenem Befund vorhanden; die Brücke wird vom Patienten weiter getragen.` : 'Der Patient trägt die Brücke beschwerdefrei weiter; eigene Kontrolle ohne Befund am Randschluss.',
    kern: recht ? `Ein Mangel an ${ctx.sp[0]} liegt vor, das Honorar entfällt aber nur bei Interessenwegfall; der Patient nutzt die Brücke weiter. Kostenfreie Nachbesserung schriftlich anbieten, kein Anerkenntnis der Rückzahlung.` : 'Das Honorar entfällt nur bei Interessenwegfall, der hier nicht vorliegt (der Patient nutzt die Brücke weiter); ein Privatgutachten bindet nicht. Nachbesserung bzw. Kontrolle schriftlich anbieten.',
    kurz: 'Honorar zurück', belege: [...belegeGE('GE-MGP-HONORAR-ZURUECK'), 'T-MG-NACHBESSERUNG-ANGEBOT'], tags: ['maengel', 'privat'], schwer: 'schwer' });
};
MGP['GE-MGP-KEINE-FRISTSETZUNG'] = (ctx) => {
  ctx.P = mgpPlan(ctx); ctx.P.eingliederung = iso(plusTage(ctx.datum, -int(60, 300)));
  const recht = chance(0.35);
  return teil({ ge: ['GE-MGP-KEINE-FRISTSETZUNG'], empf: recht ? 'akzeptieren' : 'nachbesserung_anbieten', recht: recht ? 'ja' : 'nein', quelle: 'privat',
    befund: `Krone ${ctx.sp[0]} gelöst`, begr: 'Die Kosten der Neuversorgung beim Nachbehandler sind zu erstatten.', auflage: `Erstattung von ${int(1800, 3200)} Euro.`,
    kontext: recht ? 'Zwei Nachbesserungen sind gescheitert; der Patient hat danach schriftlich erklärt, die Behandlung nicht fortsetzen zu wollen.' : 'Eine Frist zur Nachbesserung wurde nie gesetzt; der Patient ist direkt zu einer anderen Praxis gegangen.',
    kern: recht ? 'Nach zwei gescheiterten Nachbesserungen war eine Fristsetzung entbehrlich; der Einwand fehlender Frist trägt nicht. Nicht mit diesem Argument bestreiten, Vorgang an die Berufshaftpflicht geben.' : 'Ohne Frist zur Nachbesserung besteht in der Regel kein Anspruch auf Erstattung der Nachbehandlerkosten; Nachbesserung schriftlich anbieten, nichts anerkennen.',
    kurz: 'keine Fristsetzung', belege: [...belegeGE('GE-MGP-KEINE-FRISTSETZUNG'), 'T-MG-NACHBESSERUNG-ANGEBOT'], tags: ['maengel', 'privat'], schwer: 'schwer' });
};
function briefMGP(ctx, teile) {
  const t = teile[0];
  const L = [ctx.absender, `Datum: ${dstr(ctx.datum)}`, `Betreff: Zahnärztliche Behandlung von [Name], ${ctx.P.versorgung.join(', ')}`, pick(ANREDE_PRAXIS)];
  L.push(`${pick(['wir vertreten die Interessen unserer Mandantschaft.', 'in obiger Angelegenheit zeigen wir die Vertretung der patientenseitigen Interessen an.'])} Nach dem beigefügten Privatgutachten von ${GUTACHTER} (Befund: ${t.befund}) ist die ${pick(['Versorgung', 'prothetische Arbeit'])} ${t.begr.charAt(0).toLowerCase() + t.begr.slice(1)}`);
  L.push(`Wir fordern Sie auf: ${t.auflage} ${pick(['Bitte zahlen Sie binnen zwei Wochen.', 'Wir erwarten Ihre Zahlung innerhalb von 14 Tagen.'])}`);
  L.push(pick(GRUSS) + '\n' + ctx.absender);
  return L.join('\n\n');
}

// ---------------------------------------------------------------- PKV-Beratungszahnarzt
const BZ = {};
function bzPlan(versorgung, zaehne) { const P = { art: 'Privatplan', datum: null, zaehne: {}, versorgung: [versorgung] }; for (const [z, b, p] of zaehne) setz(P, z, b, p); return P; }
const EINSICHT = ['T-PATIENT-EINSICHT-202-GUTACHTEN', 'F-PKV-202', 'R-VVG-202', 'T-PATIENT-ANFRAGE-202'];
function bzWider(ctx, ge, kern, o) {
  // Gutachter liegt falsch: PKV → Einsicht nach § 202 VVG (Patient), wenn die Stellungnahme anonym bzw. ohne Befundbezug ist; sonst Patient informieren mit Befundbericht.
  const anonym = ctx.kt === 'PKV' && ctx.bzAnonym;
  return teil({ ge: [ge], empf: anonym ? 'einsicht_202_vvg' : 'patient_informieren', recht: 'nein', wer: 'Patient',
    kern: kern + (anonym ? ' Die Stellungnahme nennt weder Namen noch Befundgrundlage: der Patient verlangt Einsicht nach § 202 VVG; die Praxis liefert einen Befundbericht.' : ' Die Praxis gibt dem Patienten einen Befundbericht; den Widerspruch gegenüber dem Kostenträger führt der Patient.'),
    belege: [...belegeGE(ge), ...(anonym ? EINSICHT : [])], ...o });
}
BZ['GE-BZ-NICHT-NOTWENDIG'] = (ctx) => {
  const z = pick([16, 26, 36, 46]); ctx.P = bzPlan(`Implantat ${z} mit Krone`, [[z, 'f', 'S']]);
  const g1 = { begr: `Nach Prüfung durch ${ctx.bzName} ist die Implantatversorgung ${z} medizinisch nicht notwendig.` };
  if (ctx.kt === 'Zusatz' && chance(0.6)) return teil({ ge: ['GE-BZ-NICHT-NOTWENDIG'], empf: 'patient_informieren', recht: 'ja', wer: 'Praxis', ...g1, begr: `Implantatleistungen ${z} sind im Leistungskatalog Ihres Tarifs nicht enthalten; ${ctx.bzName} hat die Unterlagen geprüft.`, kontext: 'Der Zusatztarif erstattet laut Bedingungen nur Regelversorgungs-Anteile, keine Implantate.', kern: 'Die Grenze ergibt sich aus dem Tarif (Leistungskatalog), nicht aus fehlender Notwendigkeit; den Patienten informieren, keine fachliche Gegenstellungnahme nötig.', kurz: 'Tarifgrenze', belege: [...belegeGE('GE-BZ-NICHT-NOTWENDIG')], tags: ['bz', 'tarif'], schwer: 'leicht' });
  return bzWider(ctx, 'GE-BZ-NICHT-NOTWENDIG', `Nach dem objektiven Befund zum Behandlungszeitpunkt war die Versorgung ${z} vertretbar notwendig (Lücke mit Kippungstendenz der Nachbarn, Gegenbezahnung vorhanden).`, { ...g1, kontext: `Befund ${z}: Einzelzahnlücke seit Extraktion, Elongation des Antagonisten beginnt; Röntgen und Fotos mit Datum.`, kurz: 'nicht notwendig (unberechtigt)', tags: ['bz'], schwer: 'mittel' });
};
BZ['GE-BZ-GUENSTIGERE-ALTERNATIVE'] = (ctx) => {
  const sp = pick([[35, 36, 37], [45, 46, 47], [24, 25, 26]]); ctx.P = bzPlan(`Implantat ${sp[1]} mit Krone`, [[sp[1], 'f', 'S']]);
  const g1 = { begr: `Eine Brücke ${spanne(sp)} wäre ausreichend gewesen; wir erstatten die Kosten dieser Alternative.` };
  if (ctx.kt !== 'PKV' && chance(0.6)) return teil({ ge: ['GE-BZ-GUENSTIGERE-ALTERNATIVE'], empf: 'patient_informieren', recht: 'ja', wer: 'Praxis', ...g1, kontext: ctx.kt === 'Beihilfe' ? 'Die Beihilfevorschrift begrenzt implantologische Leistungen ohne Indikation.' : 'Der Zusatztarif begrenzt die Leistung ausdrücklich auf die günstigere Versorgung.', kern: 'Hier begrenzt das Regelwerk des Kostenträgers die Leistung ausdrücklich; das ist keine medizinische Frage. Den Patienten über den Eigenanteil informieren.', kurz: 'Alternative (Regelwerk begrenzt)', belege: belegeGE('GE-BZ-GUENSTIGERE-ALTERNATIVE'), tags: ['bz', 'alternative'], schwer: 'mittel' });
  return bzWider(ctx, 'GE-BZ-GUENSTIGERE-ALTERNATIVE', `Kosten sind kein Kriterium der medizinischen Notwendigkeit; die Brücke hätte das Beschleifen der gesunden Nachbarzähne ${sp[0]} und ${sp[2]} erfordert.`, { ...g1, kontext: `Nachbarzähne ${sp[0]} und ${sp[2]} kariesfrei und unversorgt; Aufklärung über Alternativen dokumentiert.`, kurz: 'günstigere Alternative (unberechtigt)', tags: ['bz', 'alternative'], schwer: 'mittel' });
};
BZ['GE-BZ-IMPLANTATANZAHL'] = (ctx) => {
  const kiefer = pick(['OK', 'UK']); ctx.P = bzPlan(`sechs Implantate ${kiefer} mit festsitzender Brücke`, []);
  return bzWider(ctx, 'GE-BZ-IMPLANTATANZAHL', `Die Zahl der Implantate folgt der individuellen Indikation (geringes Knochenangebot, starke Kaukräfte, festsitzende Versorgung im ${kiefer}).`, { begr: `Für die geplante Versorgung im ${kiefer} genügen vier Implantate je Kiefer.`, kontext: 'DVT-Planung mit Begründung der Implantatpositionen; Bruxismus dokumentiert.', kurz: 'Implantatanzahl (unberechtigt)', tags: ['bz', 'implantat'], schwer: 'mittel' });
};
BZ['GE-BZ-AKTENSTELLUNGNAHME'] = (ctx) => {
  const z = pick([14, 15, 24, 25]); ctx.P = bzPlan(`Krone ${z}`, [[z, 'ww', 'K']]); ctx.bzAnonym = true;
  return teil({ ge: ['GE-BZ-AKTENSTELLUNGNAHME'], empf: ctx.kt === 'Beihilfe' ? 'patient_informieren' : 'einsicht_202_vvg', recht: 'nein', wer: 'Patient',
    begr: `Unser zahnärztlicher Berater hat die Unterlagen zur Krone ${z} geprüft und hält die Maßnahme nicht für erforderlich.`,
    kontext: 'Der Berater hat den Patienten nicht untersucht; das Schreiben nennt weder Namen noch Befundgrundlage.',
    kern: ctx.kt === 'Beihilfe' ? 'Die Aktenstellungnahme ohne Untersuchung hat begrenztes Gewicht; die Praxis liefert einen Befundbericht, der Patient legt Widerspruch gegen den Bescheid ein.' : 'Die Aktenstellungnahme ist zulässig, aber ohne Untersuchung und Namen kaum überprüfbar; der Patient verlangt nach § 202 VVG Einsicht einschließlich Name und Qualifikation des Beraters, die Praxis liefert einen Befundbericht.',
    kurz: 'Aktenstellungnahme', belege: [...belegeGE('GE-BZ-AKTENSTELLUNGNAHME'), ...(ctx.kt === 'Beihilfe' ? [] : EINSICHT)], tags: ['bz', 'aktenlage'], schwer: 'mittel' });
};
BZ['GE-BZ-ERHALTUNGSWUERDIGKEIT'] = (ctx) => {
  const z = pick([36, 46, 26, 16]); ctx.P = bzPlan(`Extraktion ${z}, Implantat ${z}`, [[z, 'x', 'S']]);
  return bzWider(ctx, 'GE-BZ-ERHALTUNGSWUERDIGKEIT', `Die Prognose von ${z} ist nach Stadium, Lockerung, Furkation und Knochenabbau dokumentiert ungünstig; maßgeblich ist die Vertretbarkeit zum Behandlungszeitpunkt.`, { begr: `Zahn ${z} hätte erhalten werden können; ein Implantat war nicht notwendig.`, kontext: `Befund ${z}: Furkation Grad III, Lockerungsgrad II, Knochenabbau 70 %, Längsfraktur der distalen Wurzel im DVT.`, kurz: 'Erhaltungswürdigkeit (unberechtigt)', tags: ['bz', 'erhaltungswuerdigkeit'], schwer: 'mittel' });
};
BZ['GE-BZ-IMPLANTAT-RISIKOPATIENT'] = (ctx) => {
  const z = pick([36, 46, 26]); ctx.P = bzPlan(`Implantat ${z}`, [[z, 'f', 'S']]);
  const g1 = { begr: 'Bei Diabetes mellitus ist eine Implantatversorgung nicht indiziert.' };
  if (chance(0.35)) return teil({ ge: ['GE-BZ-IMPLANTAT-RISIKOPATIENT'], empf: 'patient_informieren', recht: 'ja', wer: 'Praxis', ...g1, kontext: `HbA1c ${int(95, 115) / 10} %, Diabetes nicht eingestellt, Parodontitis unbehandelt; eine Aufklärung über das Risiko ist nicht dokumentiert.`, kern: 'Die Bedingungen der Leitlinie (Stoffwechseleinstellung, Parodontalstatus, Aufklärung) sind nicht erfüllt; den Einwand nicht bestreiten, den Patienten informieren und die Planung überdenken.', kurz: 'Risikopatient (berechtigt)', belege: belegeGE('GE-BZ-IMPLANTAT-RISIKOPATIENT'), tags: ['bz', 'implantat'], schwer: 'mittel' });
  return bzWider(ctx, 'GE-BZ-IMPLANTAT-RISIKOPATIENT', 'Diabetes ist kein pauschaler Ausschluss; die Bedingungen sind erfüllt (gut eingestellter Stoffwechsel, behandelte Parodontitis, Aufklärung über Periimplantitis).', { ...g1, kontext: `HbA1c ${int(60, 70) / 10} %, Parodontitis behandelt und stabil, Aufklärung zum Periimplantitisrisiko unterschrieben.`, kurz: 'Risikopatient (unberechtigt)', tags: ['bz', 'implantat'], schwer: 'mittel' });
};
BZ['GE-BZ-ROENTGEN-KEINE-INDIKATION'] = (ctx) => {
  const z = pick([15, 25, 35, 45]); ctx.P = bzPlan(`Wurzelkanalbehandlung und Krone ${z}`, [[z, 'ww', 'K']]);
  return bzWider(ctx, 'GE-BZ-ROENTGEN-KEINE-INDIKATION', `Maßgeblich ist der klinische Befund an ${z} (Perkussionsschmerz, negative Sensibilität, Fistel), den der Berater nicht erhoben hat; das Röntgenbild ist nur zweidimensional.`, { begr: `Auf dem vorgelegten OPG ist an ${z} kein behandlungsbedürftiger Befund erkennbar.`, kontext: `Klinischer Befund ${z}: Perkussion positiv, Sensibilität negativ, Fistel vestibulär, Foto vorhanden.`, kurz: 'Röntgen ohne Befund (unberechtigt)', tags: ['bz', 'roentgen'], schwer: 'mittel' });
};
BZ['GE-BZ-FUNKTIONSANALYSE'] = (ctx) => {
  ctx.P = bzPlan('Funktionsanalyse und Aufbissschiene', []);
  const g1 = { begr: 'Funktionsanalytische Leistungen ohne Indikation; keine Erstattung.' };
  if (chance(0.4)) return teil({ ge: ['GE-BZ-FUNKTIONSANALYSE'], empf: 'patient_informieren', recht: 'ja', wer: 'Praxis', ...g1, kontext: 'Die Funktionsanalyse wurde ohne Beschwerden und ohne umfangreiche Sanierung als Vorsorge durchgeführt.', kern: 'Eine anerkannte Indikation ist nicht dokumentiert; den Einwand nicht bestreiten, den Patienten über den Eigenanteil informieren.', kurz: 'Funktionsanalyse ohne Indikation', belege: belegeGE('GE-BZ-FUNKTIONSANALYSE'), tags: ['bz', 'funktion'], schwer: 'leicht' });
  return bzWider(ctx, 'GE-BZ-FUNKTIONSANALYSE', 'Eine anerkannte Indikation liegt vor (CMD-Befund mit Schmerz und eingeschränkter Mundöffnung bzw. umfangreiche Sanierung).', { ...g1, kontext: 'CMD-Befund: Schmerz Kiefergelenk links, Mundöffnung 30 mm; umfangreiche Neuversorgung beider Kiefer geplant.', kurz: 'Funktionsanalyse (unberechtigt)', tags: ['bz', 'funktion'], schwer: 'mittel' });
};
BZ['GE-BZ-UNTERLAGEN-ANGEFORDERT'] = (ctx) => {
  ctx.P = bzPlan('Brücke 24–26', [[24, 'ww', 'K'], [25, 'f', 'B'], [26, 'kw', 'K']]);
  const ent = chance(0.5);
  return teil({ ge: ['GE-BZ-UNTERLAGEN-ANGEFORDERT'], empf: ent ? 'akzeptieren' : 'patient_informieren', recht: ent ? 'ja' : 'offen', wer: ent ? 'Praxis' : 'Patient', adressatPraxis: true,
    begr: 'Bitte übersenden Sie uns die Röntgenaufnahmen und Behandlungsunterlagen zur Prüfung durch unseren beratenden Zahnarzt.',
    kontext: ent ? 'Eine Schweigepflichtentbindung des Patienten für diesen Vorgang liegt dem Schreiben bei.' : 'Dem Schreiben liegt keine Einwilligung bzw. Schweigepflichtentbindung des Patienten bei.',
    kern: ent ? 'Mit Schweigepflichtentbindung darf die Praxis die für die Leistungsprüfung erforderlichen Unterlagen übersenden.' : 'Ohne Einwilligung des Patienten keine Herausgabe; den Patienten informieren, dass er entscheidet und eine Einzeleinwilligung erteilen kann.',
    kurz: 'Unterlagen angefordert', belege: belegeGE('GE-BZ-UNTERLAGEN-ANGEFORDERT'), tags: ['bz', 'unterlagen'], schwer: 'leicht' });
};
BZ['GE-BZ-UNTERSUCHUNG-VERLANGT'] = (ctx) => {
  ctx.P = bzPlan('Implantate 35 und 36', [[35, 'f', 'S'], [36, 'f', 'S']]);
  return teil({ ge: ['GE-BZ-UNTERSUCHUNG-VERLANGT'], empf: 'patient_informieren', recht: 'ja', wer: 'Patient',
    begr: 'Bitte vereinbaren Sie einen Termin bei unserem Vertrauenszahnarzt zur Untersuchung vor Kostenzusage.',
    kontext: 'Die Behandlung hat noch nicht begonnen; der Plan wurde vorab zur Kostenzusage eingereicht.',
    kern: 'Die Untersuchung durch einen vom Versicherer beauftragten Zahnarzt ist zulässig (Obliegenheit); der Patient entscheidet selbst. Den Patienten informieren, keine Stellungnahme der Praxis nötig.',
    kurz: 'Untersuchung verlangt', belege: [...belegeGE('GE-BZ-UNTERSUCHUNG-VERLANGT'), 'F-PKV-UNTERSUCHUNG'], tags: ['bz'], schwer: 'leicht' });
};
BZ['GE-BZ-BEIHILFE-KFO-GUTACHTEN'] = (ctx) => {
  ctx.P = { art: 'KFO_privat', datum: null, versorgung: ['kieferorthopädische Behandlung eines Erwachsenen'], alter_bei_beginn: int(22, 40) };
  const recht = chance(0.4);
  return teil({ ge: ['GE-BZ-BEIHILFE-KFO-GUTACHTEN'], empf: 'patient_informieren', recht: recht ? 'ja' : 'nein', wer: 'Patient',
    begr: 'Ästhetische Gründe sind nicht ausgeschlossen; eine Behandlungsalternative ist vorhanden.',
    kontext: recht ? 'Die Behandlung erfolgt vorwiegend wegen eines Engstands der Front ohne funktionelle Folgen.' : 'CMD mit Schmerzen, Kopfbiss mit Abrasionen; die Kieferchirurgie bestätigt, dass es keine Alternative gibt.',
    kern: recht ? 'Die Voraussetzungen für Erwachsenen-KFO in der Bundesbeihilfe (ausschließlich medizinisch, keine Alternative, erhebliche Folgeprobleme) sind nicht belegt; den Patienten informieren.' : 'Alle drei Voraussetzungen sind durch Befunde belegt; die Praxis bescheinigt die Befunde, der Patient legt Widerspruch gegen den Bescheid ein.',
    kurz: 'KFO Erwachsene Beihilfe', belege: belegeGE('GE-BZ-BEIHILFE-KFO-GUTACHTEN'), tags: ['bz', 'beihilfe', 'kfo'], schwer: 'mittel' });
};
function vageBZ(ctx) {
  ctx.P = bzPlan('Kronen 16 und 26', [[16, 'kw', 'K'], [26, 'kw', 'K']]);
  return teil({ ge: [], empf: 'rueckfrage', recht: 'offen', wer: 'Patient',
    begr: 'Nach Prüfung durch unseren Fachbereich sind die geplanten Maßnahmen nur teilweise nachvollziehbar.',
    kontext: 'Das Schreiben nennt weder Zahn noch Position noch Grund.', kern: 'Unklar, welche Maßnahme aus welchem Grund beanstandet wird; der Patient fragt schriftlich nach (bei PKV mit Bitte um Einsicht in die Stellungnahme), erst dann fachliche Stellungnahme.',
    kurz: 'unklar (Rückfrage)', belege: ctx.kt === 'Beihilfe' ? ['T-PATIENT-GUTACHTEN-ERKLAERUNG'] : ['T-PATIENT-ANFRAGE-202', 'F-PKV-202'], tags: ['vage', 'bz'], schwer: 'mittel' });
}
function briefBZ(ctx, teile) {
  const t = teile[0];
  const L = [ctx.absender + '\n' + pick(['Leistungsabteilung Zahn', 'Leistungsservice', ctx.kt === 'Beihilfe' ? 'Festsetzungsstelle' : 'Abteilung Zahnleistungen'])];
  L.push(`Datum: ${dstr(ctx.datum)}`);
  L.push(pick([`Ihr Heil- und Kostenplan vom ${dstr(ctx.planDatum)}`, `Kostenvoranschlag vom ${dstr(ctx.planDatum)} – ${ctx.P.versorgung.join(', ')}`, `Leistungsanfrage vom ${dstr(ctx.planDatum)}`]) + `\n${ctx.kt === 'Beihilfe' ? 'Beihilfenummer' : 'Versicherungsnummer'}: [Nummer]`);
  L.push(pick(t.adressatPraxis ? ANREDE_PRAXIS : ANREDE_PATIENT));
  const kosten = int(9, 64) * 100 + int(0, 99);
  L.push(pick(['wir haben die eingereichten Unterlagen geprüft.', 'vielen Dank für die Übersendung des Heil- und Kostenplans.', 'zu der geplanten Behandlung teilen wir Ihnen das Ergebnis unserer Prüfung mit.', 'Ihre Anfrage zur Kostenübernahme haben wir erhalten und bearbeitet.'])
    + ' ' + pick([`Geplant ist ${ctx.P.versorgung.join(', ')} mit voraussichtlichen Kosten von ${kosten.toLocaleString('de-DE')} Euro.`, `Vorgelegt wurde ein Heil- und Kostenplan über ${ctx.P.versorgung.join(', ')} (voraussichtlich ${kosten.toLocaleString('de-DE')} Euro).`, `Es geht um ${ctx.P.versorgung.join(', ')}.`]));
  L.push(pick([
    ctx.kt === 'Beihilfe' ? 'Beihilfefähig sind nur notwendige und wirtschaftlich angemessene Aufwendungen.' : 'Leistungen erbringen wir für medizinisch notwendige Heilbehandlungen im Rahmen Ihres Tarifs.',
    ctx.kt === 'Beihilfe' ? 'Wir haben den Plan nach den Beihilfevorschriften geprüft.' : 'Grundlage unserer Prüfung sind Ihre Versicherungsbedingungen.',
    'Zur Prüfung haben wir den Plan unserem zahnärztlichen Fachbereich vorgelegt.',
  ]) + ` ${t.begr}`);
  if (!['GE-BZ-UNTERLAGEN-ANGEFORDERT', 'GE-BZ-UNTERSUCHUNG-VERLANGT'].includes(t.ge[0])) L.push(pick([
    `Eine Kostenzusage für ${ctx.P.versorgung.join(', ')} können wir daher nicht oder nur eingeschränkt geben.`,
    'Die Erstattung erfolgt entsprechend eingeschränkt.',
    ctx.kt === 'Beihilfe' ? 'Gegen diesen Bescheid kann innerhalb eines Monats Widerspruch erhoben werden.' : 'Wir bitten um Ihr Verständnis.',
  ]));
  else L.push(pick(['Bis dahin können wir über die Kostenübernahme nicht entscheiden.', 'Nach Eingang prüfen wir den Vorgang abschließend.', 'Wir melden uns danach wieder bei Ihnen.']));
  if (ctx.bzAnonym && t.ge[0] !== 'GE-BZ-AKTENSTELLUNGNAHME') L.push('Die Prüfung erfolgte nach Aktenlage.');
  L.push(pick(GRUSS_KASSE) + '\n' + pick(['Ihre Leistungsabteilung', '[Sachbearbeitung]', 'Ihr Kundenservice']));
  return L.join('\n\n');
}

// ---------------------------------------------------------------- Planung der Fälle
const PLAN = [
  // [bereich-gruppe, GE oder Sonderfall, Anzahl]
  ...Object.entries({
    'GE-ZE-PFEILER-NICHT-ERHALTUNGSWUERDIG': 6, 'GE-ZE-VORBEHANDLUNG-FEHLT': 5, 'GE-ZE-PAR-VORBEHANDLUNG': 5, 'GE-ZE-ROENTGEN-FEHLT': 4, 'GE-ZE-BEFUND-NICHT-PLAUSIBEL': 6,
    'GE-ZE-BEFUNDKLASSE-FALSCH': 5, 'GE-ZE-BRUECKENSPANNE': 6, 'GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT': 7, 'GE-ZE-ERNEUERUNG-NICHT-NOETIG': 4, 'GE-ZE-TELESKOP-STATT-MODELLGUSS': 5,
    'GE-ZE-WUNSCHVERSORGUNG-ABGELEHNT': 4, 'GE-ZE-STIFTAUFBAU': 6, 'GE-ZE-DISPARALLEL': 5, 'GE-ZE-METALLBASIS': 4, 'GE-ZE-STUETZSTIFT': 4, 'GE-ZE-INTERIM': 5,
    'GE-ZE-GEGENBEZAHNUNG': 4, 'GE-ZE-MUNDHYGIENE': 4, 'GE-ZE-SUPRA-AUSNAHMEFALL': 4, 'GE-ZE-ADHAESIVBRUECKE': 4, 'GE-ZE-THERAPIESCHRITT': 3, 'GE-ZE-VERBLENDUNG': 4,
    'GE-ZE-BONUS': 4, 'GE-VERFAHREN-FRIST-UEBERSCHRITTEN': 3,
  }).map(([g, n]) => ['ZE', g, n]),
  ['ZE', 'MEHRFACH', 24], ['ZE', 'VAGE', 8],
  ...Object.entries({ 'GE-PAR-KLASSIFIKATION': 4, 'GE-PAR-ROENTGEN-ALT': 3, 'GE-PAR-KEINE-BEHANDLUNGSBEDUERFTIGKEIT': 3, 'GE-PAR-ZAHN-NICHT-ERHALTUNGSWUERDIG': 4, 'GE-PAR-UPT-VERLAENGERUNG': 3, 'GE-PAR-MITWIRKUNG': 2 }).map(([g, n]) => ['PAR', g, n]),
  ['PAR', 'VAGE', 1],
  ...Object.entries({ 'GE-KFO-KIG-EINSTUFUNG': 6, 'GE-KFO-ERWACHSENER': 3, 'GE-KFO-UNTERLAGEN': 3 }).map(([g, n]) => ['KFO', g, n]), ['KFO', 'VAGE', 1],
  ['KB', 'GE-KB-AUFBISSBEHELF', 6],
  ...Object.entries({ 'GE-MG-FRIST-ABGELAUFEN': 4, 'GE-MG-NICHT-BENACHRICHTIGT': 3, 'GE-MG-URSACHE-NICHT-MANGEL': 5, 'GE-MG-NEUANFERTIGUNG-STATT-NACHBESSERUNG': 4, 'GE-MG-REGRESS-OHNE-NACHBESSERUNG': 4, 'GE-MG-OKKLUSION': 3, 'GE-MG-LABORFEHLER': 3 }).map(([g, n]) => ['MG', g, n]),
  ...Object.entries({ 'GE-MGP-HONORAR-ZURUECK': 4, 'GE-MGP-KEINE-FRISTSETZUNG': 3 }).map(([g, n]) => ['MGP', g, n]),
  ...Object.entries({ 'GE-BZ-NICHT-NOTWENDIG': 5, 'GE-BZ-GUENSTIGERE-ALTERNATIVE': 4, 'GE-BZ-IMPLANTATANZAHL': 3, 'GE-BZ-AKTENSTELLUNGNAHME': 3, 'GE-BZ-ERHALTUNGSWUERDIGKEIT': 3, 'GE-BZ-IMPLANTAT-RISIKOPATIENT': 3, 'GE-BZ-ROENTGEN-KEINE-INDIKATION': 2, 'GE-BZ-FUNKTIONSANALYSE': 3, 'GE-BZ-UNTERLAGEN-ANGEFORDERT': 3, 'GE-BZ-UNTERSUCHUNG-VERLANGT': 2, 'GE-BZ-BEIHILFE-KFO-GUTACHTEN': 2 }).map(([g, n]) => ['BZ', g, n]),
  ['BZ', 'VAGE', 2],
];
// Bausteine, die sich für Mehrfachgutachten kombinieren lassen (zahnbezogen, ohne Ablehnung des ganzen Plans)
const KOMBI = ['GE-ZE-PFEILER-NICHT-ERHALTUNGSWUERDIG', 'GE-ZE-BEFUND-NICHT-PLAUSIBEL', 'GE-ZE-ERNEUERUNG-NICHT-NOETIG', 'GE-ZE-UEBERKRONUNG-NICHT-INDIZIERT', 'GE-ZE-STIFTAUFBAU', 'GE-ZE-DISPARALLEL', 'GE-ZE-GEGENBEZAHNUNG', 'GE-ZE-SUPRA-AUSNAHMEFALL', 'GE-ZE-ADHAESIVBRUECKE', 'GE-ZE-INTERIM'];

const PRIO = ['einspruch_obergutachten', 'nachbesserung_anbieten', 'neuer_antrag_mit_aenderungen', 'akzeptieren', 'einsicht_202_vvg', 'patient_informieren', 'rueckfrage'];

function neuCtx(gruppe) {
  const ctx = { gruppe, belegt: new Set(), layout: int(0, 2) === 0 ? 0 : 1 };
  ctx.datum = zwischen(tag(2025, 3, 10), tag(2026, 11, 20));
  ctx.planDatum = plusTage(ctx.datum, -int(18, 40));
  ctx.befundDatum = plusTage(ctx.planDatum, -int(3, 30));
  ctx.zugang = plusTage(ctx.datum, int(2, 5));
  ctx.kzv = pick(KZV);
  if (gruppe === 'BZ') { ctx.kt = wpickKt(); ctx.absender = ctx.kt === 'PKV' ? pick(PKV) : ctx.kt === 'Zusatz' ? pick(ZUSATZ) : pick(BEIHILFE); ctx.adressat = 'patient'; ctx.bzAnonym = chance(0.55); ctx.bzName = ctx.bzAnonym ? pick(['unseren beratenden Zahnarzt', 'unseren zahnärztlichen Beratungsdienst']) : `unseren beratenden Zahnarzt ${GUTACHTER}`; }
  else if (gruppe === 'MGP') { ctx.kt = pick(['Privatpatient', 'PKV']); ctx.absender = pick(KANZLEI); ctx.adressat = 'praxis'; }
  else { ctx.kt = 'GKV'; ctx.absender = pick(KASSEN); ctx.adressat = ctx.layout === 1 && chance(0.25) ? 'patient' : 'praxis'; }
  return ctx;
}
function wpickKt() { const r = rnd(); return r < 0.6 ? 'PKV' : r < 0.8 ? 'Zusatz' : 'Beihilfe'; }

function baue(slot, nummer) {
  const [gruppe, art] = slot;
  const ctx = neuCtx(gruppe);
  let teile = [];
  if (gruppe === 'ZE') {
    ctx.P = neuHKP();
    if (art === 'MEHRFACH') {
      const k = chance(0.6) ? 2 : 3;
      const gs = shuffle([...KOMBI]);
      for (const g of gs) { if (teile.length >= k) break; const t = ZE[g](ctx); if (t) teile.push(t); }
      // Gesamtergebnis bei Mehrfachgutachten: teilweise befürwortet
      teile.forEach((t) => { t.ergebnis = 'teilweise_befuerwortet'; });
    } else if (art === 'VAGE') teile = [vageZE(ctx)];
    else { const t = ZE[art](ctx); if (!t) throw new Error('Baustein ohne Zähne: ' + art); teile = [t]; }
    // unstrittige Krone als befürworteter Teil, damit der Plan nicht nur aus dem Streitpunkt besteht
    if (!['GE-ZE-METALLBASIS', 'GE-ZE-STUETZSTIFT', 'GE-ZE-TELESKOP-STATT-MODELLGUSS'].includes(art) && chance(0.5)) {
      const k = nimm(ctx, [[16], [26], [36], [46], [14], [24], [34], [44], [17], [27]]);
      if (k) { setz(ctx.P, k[0], 'kw', 'K'); fz(ctx.P, '1.1', [k[0]]); ctx.P.versorgung.push(`Krone ${k[0]}`); }
    }
  } else if (gruppe === 'PAR') teile = [art === 'VAGE' ? vagePAR(ctx) : PAR[art](ctx)];
  else if (gruppe === 'KFO') teile = [art === 'VAGE' ? vageKFO(ctx) : KFO[art](ctx)];
  else if (gruppe === 'KB') teile = [KB[art](ctx)];
  else if (gruppe === 'MG') teile = [MG[art](ctx)];
  else if (gruppe === 'MGP') teile = [MGP[art](ctx)];
  else if (gruppe === 'BZ') {
    if (art === 'GE-BZ-BEIHILFE-KFO-GUTACHTEN') { ctx.kt = 'Beihilfe'; ctx.absender = pick(BEIHILFE); }
    if (art === 'GE-BZ-UNTERLAGEN-ANGEFORDERT') ctx.adressat = 'praxis';
    teile = [art === 'VAGE' ? vageBZ(ctx) : BZ[art](ctx)];
  }
  const P = ctx.P; if (P.datum === null || P.datum === undefined) P.datum = iso(ctx.planDatum);
  if (P.roentgen && !P.roentgen.datum) P.roentgen.datum = iso(plusTage(ctx.planDatum, -int(20, 120)));
  ctx.ergebnis = teile.some((t) => t.ergebnis === 'nicht_befuerwortet') && teile.length === 1 ? 'nicht_befuerwortet' : teile.every((t) => t.ergebnis === null) ? null : 'teilweise_befuerwortet';
  if (['MG', 'MGP', 'BZ'].includes(gruppe)) ctx.ergebnis = null;

  // Text
  let brief;
  if (gruppe === 'ZE') brief = briefZE(ctx, teile);
  else if (gruppe === 'PAR' || gruppe === 'KFO' || gruppe === 'KB') brief = briefKurz(ctx, teile, gruppe);
  else if (gruppe === 'MG') brief = briefMG(ctx, teile);
  else if (gruppe === 'MGP') brief = briefMGP(ctx, teile);
  else brief = briefBZ(ctx, teile);

  // Erwartung
  const empfehlung = PRIO.find((e) => teile.some((t) => t.empf === e));
  const rechte = teile.map((t) => t.recht);
  const recht = rechte.every((r) => r === 'ja') ? 'ja' : rechte.every((r) => r === 'nein') ? 'nein' : rechte.every((r) => r === 'offen') ? 'offen' : 'teilweise';
  const angenommen = teile.filter((t) => t.recht === 'ja' || t.recht === 'teilweise');
  const ga = [...new Set(angenommen.flatMap((t) => t.ga))];
  const opsAll = angenommen.flatMap((t) => t.ops);
  let belege = sauber(teile.flatMap((t) => t.belege).map(muss));
  if (ctx.kt === 'Beihilfe') belege = belege.filter((b) => !/^(R-VVG-|R-MBKK-|F-PKV-|T-PATIENT-EINSICHT-202|T-PATIENT-ANFRAGE-202)/.test(b));
  if (!belege.length) belege = sauber(['T-PATIENT-GUTACHTEN-ERKLAERUNG']);
  const wer = teile.some((t) => t.wer === 'Praxis') ? 'Praxis' : 'Patient';
  const kern = teile.length === 1 ? teile[0].kern : `Das Gutachten enthält ${teile.length} Auflagen, die einzeln zu bewerten sind: ${teile.map((t) => t.kurz).join('; ')}. ` + (teile.some((t) => t.empf === 'einspruch_obergutachten') && angenommen.length ? 'Berechtigte Auflagen übernehmen bzw. im Einspruch zugestehen, gegen die übrigen fristgerecht Einspruch einlegen.' : 'Alle Auflagen sind berechtigt; sie werden gemeinsam in einem neuen Antrag umgesetzt.');
  const gutachtenEinwaende = [...new Set(teile.flatMap((t) => t.ge))];
  const bereich = { ZE: 'planungsgutachten_kasse', PAR: 'planungsgutachten_kasse', KFO: 'planungsgutachten_kasse', KB: 'planungsgutachten_kasse', MG: 'maengelgutachten', MGP: 'maengelgutachten', BZ: 'beratungszahnarzt_pkv' }[gruppe];
  const teilbereich = { ZE: 'ZE', PAR: 'PAR', KFO: 'KFO', KB: 'KB', MG: 'ZE', MGP: 'privat', BZ: ctx.kt === 'Beihilfe' ? 'Beihilfe' : 'PKV' }[gruppe];
  const schwer = teile.length > 1 ? 'schwer' : teile[0].schwer;
  const tags = [...new Set([...teile.flatMap((t) => t.tags), ...(teile.length > 1 ? ['mehrfach'] : []), ...(recht === 'teilweise' && teile.length > 1 ? ['gemischt'] : [])])];
  const fall = {
    id: 'XG-' + String(nummer).padStart(4, '0'),
    nachgestellt: true,
    saeule: 'gutachten',
    bereich, teilbereich,
    kostentraeger: ctx.kt,
    ...(ctx.kt === 'Beihilfe' ? { land: 'Bund' } : {}),
    absender: ctx.absender,
    gutachter: gruppe === 'BZ' ? (ctx.bzAnonym ? 'beratender Zahnarzt (ohne Namen)' : `beratender Zahnarzt ${GUTACHTER}`) : gruppe === 'MGP' ? `Privatgutachter ${GUTACHTER}` : `Gutachter ${GUTACHTER}`,
    adressat: ctx.adressat,
    datum: iso(ctx.datum),
    zugang: iso(ctx.zugang),
    gutachten_ergebnis: ctx.ergebnis,
    schreiben: brief,
    plan: P,
    praxis_kontext: teile.map((t) => t.kontext).join(' '),
    erwartung: {
      gutachten_einwand_ids: gutachtenEinwaende,
      empfehlung,
      gutachter_hat_recht: recht,
      gutachter_aenderung_ids: ga,
      erwartete_planaenderung: opsAll,
      wer_handelt: wer,
      belege_erlaubt: belege,
      kernaussage: kern,
      ...(teile.length > 1 ? { teile: teile.map((t) => ({ gutachten_einwand_ids: t.ge, empfehlung: t.empf, gutachter_hat_recht: t.recht, gutachter_aenderung_ids: (t.recht === 'ja' || t.recht === 'teilweise') ? t.ga : [], kernaussage: t.kern })) } : {}),
    },
    schwierigkeit: schwer,
    tags,
  };
  return fall;
}

// ---------------------------------------------------------------- Lauf
function schindeln(t) { const w = t.toLowerCase().replace(/[0-9.,€]+/g, '#').split(/\s+/); const s = new Set(); for (let i = 0; i + 4 <= w.length; i++) s.add(w.slice(i, i + 4).join(' ')); return s; }
function aehnlich(a, b) { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n); }

const slots = [];
for (const [g, a, n] of PLAN) for (let i = 0; i < n; i++) slots.push([g, a]);
shuffle(slots);
const faelle = []; const sch = [];
for (const slot of slots) {
  let f, sh, best = null, bestSim = 2;
  for (let v = 0; v < 25; v++) {
    f = baue(slot, faelle.length + 1);
    sh = schindeln(f.schreiben);
    const sim = sch.reduce((m, s) => Math.max(m, aehnlich(sh, s)), 0);
    if (sim < bestSim) { best = [f, sh]; bestSim = sim; }
    if (sim < 0.78 && woerter(f.schreiben) >= 60) break;
  }
  [f, sh] = best;
  sch.push(sh); faelle.push(f);
}
fs.writeFileSync(path.join(DIR, 'faelle_gutachten.jsonl'), faelle.map((f) => JSON.stringify(f)).join('\n') + '\n', 'utf8');

const zaehl = (fn) => faelle.reduce((m, f) => { for (const k of [].concat(fn(f))) m[k] = (m[k] || 0) + 1; return m; }, {});
console.log('Gutachten-Fälle:', faelle.length);
console.log('Teilbereich:', zaehl((f) => f.teilbereich));
console.log('Kostenträger:', zaehl((f) => f.kostentraeger));
console.log('Empfehlung:', zaehl((f) => f.erwartung.empfehlung));
console.log('Gutachter hat recht:', zaehl((f) => f.erwartung.gutachter_hat_recht));
