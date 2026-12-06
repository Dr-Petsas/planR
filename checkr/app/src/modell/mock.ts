// Mock-Modelle für Tests und Prüfstand. Kein Netz, kein Live-Modell.
//
// - BasisMock: nimmt den besten Einwand-Kandidaten der Suche und dessen Belege. Misst damit, wie gut
//   die Wissenssuche allein ist, und beweist den Durchlauf (Klempnerei).
// - OrakelMock: kennt die Erwartung des Prüfstandfalls und antwortet "richtig". Zeigt, dass der Code
//   eine richtige Antwort nicht kaputt prüft.
// - GegenprobeMock: Orakel plus absichtlich falsche Teile (erfundenes Aktenzeichen, unsichere id,
//   falscher Betrag, Absatz ohne Beleg …). Jede Einspielung muss gestrichen oder markiert werden.
//
// Die Mocks dürfen einfache Testlogik enthalten; sie sind nicht Teil des Produkts.
import { erwartungTeile, positionenVon, type BeispielFall } from '../einlesen/fall.ts'
import type { Eintrag, KostentraegerHatRecht, MarkierungArt, ModellAbsatz, ModellAntwort, ModellBeanstandung, Position } from '../typen.ts'
import { einwandBelege, zitierbar, wissenLaden, type Wissen } from '../wissen/laden.ts'
import type { Modell, ModellAnfrage } from './adapter.ts'
import { freihandZitat } from '../entwurf/pruefen.ts'
import { suchen } from '../wissen/suche.ts'

const RECHT_AUS_EMPFEHLUNG: Record<string, KostentraegerHatRecht> = {
  widersprechen: 'nein', einspruch_obergutachten: 'nein', einsicht_202_vvg: 'nein', korrigieren: 'ja', patient_informieren: 'ja',
  nachbesserung_anbieten: 'ja', neuer_antrag_mit_aenderungen: 'ja', akzeptieren: 'ja', pruefen: 'offen', rueckfrage: 'offen',
}

/** Empfehlungswerte der Wissensbasis (gutachten_einwaende) auf die Werte des Prüfstands. */
const DB_EMPFEHLUNG: Record<string, string> = {
  einspruch: 'einspruch_obergutachten', neuer_antrag: 'neuer_antrag_mit_aenderungen', nachbessern: 'nachbesserung_anbieten',
}

function leer(a: ModellAnfrage): ModellAntwort {
  return {
    felder: { absender_art: null, kostentraeger: a.meta.fall.kostentraeger ?? null, land: a.meta.fall.land ?? null, datum: a.meta.fall.datum ?? null, fristen: [] },
    beanstandungen: [],
    empfehlung: 'rueckfrage',
    rueckfrage: { noetig: true, fragen: [] },
    stellungnahme_praxis: { absaetze: [] },
    brief_patient: { absaetze: [] },
    vorlage_patient: null,
  }
}

const positionen = (a: ModellAnfrage): Position[] => positionenVon(a.meta.fall)

export class BasisMock implements Modell {
  name = 'mock-basis'
  live = false
  async antworten(a: ModellAnfrage): Promise<string> {
    const aus = leer(a)
    const k = a.meta.kontext
    const best = k.einwaende[0]?.eintrag
    if (!best) {
      aus.rueckfrage.fragen.push('Welche Position wurde aus welchem Grund gekürzt?')
      return JSON.stringify(aus)
    }
    const p = positionen(a).find((x) => x.faktor != null) ?? null
    const empf = (DB_EMPFEHLUNG[String(best.empfehlung)] ?? String(best.empfehlung)) as ModellBeanstandung['empfehlung']
    aus.beanstandungen.push({
      nr: p?.nr ?? null, faktor: p?.faktor ?? null, betrag: p?.betrag ?? null,
      kuerzung: a.meta.fall.rechnung?.kuerzung ?? null,
      grund_stichwort: String(best.titel), einwand_ids: [best.id], empfehlung: empf,
      kostentraeger_hat_recht: RECHT_AUS_EMPFEHLUNG[empf] ?? 'offen', sicherheit: 0.7,
    })
    aus.empfehlung = empf
    aus.rueckfrage.noetig = false
    for (const g of ((best.gegenargumente as { belege?: string[] }[]) ?? []).slice(0, 2)) {
      const ids = (g.belege ?? []).filter((id) => k.gezeigt.has(id))
      if (ids.length) aus.stellungnahme_praxis.absaetze.push({ text: 'Die Praxis erläutert die beanstandete Position fachlich.', beleg_ids: ids })
    }
    const kt = a.meta.fall.kostentraeger
    const pat = kt ? `T-PATIENT-WARUM-${kt === 'Beihilfe' ? 'BEIHILFE' : kt === 'Zusatz' ? 'ZUSATZ' : 'PKV'}` : ''
    if (k.gezeigt.has(pat)) aus.brief_patient.absaetze.push({ text: 'Wir erklären Ihnen kurz, worum es in dem Schreiben geht.', beleg_ids: [pat] })
    const frist = k.belege.find((e) => e.art === 'frist_verfahren')
    if (frist) aus.felder.fristen.push({ beleg_id: frist.id })
    return JSON.stringify(aus)
  }
}

/** Erwartete Antwort aus dem Prüfstandfall. */
export function orakelAntwort(a: ModellAnfrage, fall: BeispielFall, w: Wissen): ModellAntwort {
  const aus = leer(a)
  const erw = fall.erwartung
  const erlaubt = erw.belege_erlaubt
  const teile = erwartungTeile(fall)
  const pos = positionen(a)
  const benutzt = new Set<string>()
  for (const t of teile) {
    if (t.empfehlung === 'rueckfrage') continue
    // Testlogik: Position, deren Nummer im Schreiben steht und noch nicht vergeben ist
    const p = pos.find((x) => x.faktor != null && !benutzt.has(x.nr) && fall.schreiben.includes(x.nr)) ?? null
    if (p) benutzt.add(p.nr)
    aus.beanstandungen.push({
      nr: p?.nr ?? null, faktor: p?.faktor ?? null, betrag: p?.betrag ?? null, kuerzung: t.kuerzung ?? null,
      grund_stichwort: 'laut Schreiben', einwand_ids: t.einwand_ids, empfehlung: t.empfehlung as ModellBeanstandung['empfehlung'],
      kostentraeger_hat_recht: t.recht as KostentraegerHatRecht, sicherheit: 0.95,
    })
    const bezug = new Set(t.einwand_ids.flatMap((id) => (w.nachId.get(id) ? einwandBelege(w.nachId.get(id)!) : [])))
    let ids = erlaubt.filter((id) => bezug.has(id) && !id.startsWith('T-PATIENT'))
    if (!ids.length) ids = erlaubt.filter((id) => !id.startsWith('T-PATIENT')).slice(0, 3)
    if (ids.length) aus.stellungnahme_praxis.absaetze.push({ text: 'Die Praxis erläutert die beanstandete Position fachlich.', beleg_ids: ids.slice(0, 6) })
  }
  aus.empfehlung = erw.empfehlung as ModellAntwort['empfehlung']
  aus.rueckfrage.noetig = erw.empfehlung === 'rueckfrage'
  if (aus.rueckfrage.noetig) aus.rueckfrage.fragen.push('Welche Position wurde aus welchem Grund gekürzt?')
  const patient = erlaubt.filter((id) => id.startsWith('T-PATIENT') || id.startsWith('F-'))
  if (patient.length) aus.brief_patient.absaetze.push({ text: 'Wir erklären Ihnen in einfachen Worten, worum es in dem Schreiben geht.', beleg_ids: patient.slice(0, 3) })
  const muster = erlaubt.map((id) => w.nachId.get(id)).find((e) => e?.art === 'textbaustein' && e.baustein_typ === 'muster_patient')
  if (muster) aus.vorlage_patient = { textbaustein_id: muster.id }
  const frist = erlaubt.find((id) => w.nachId.get(id)?.art === 'frist_verfahren')
  if (frist) aus.felder.fristen.push({ beleg_id: frist })
  return aus
}

export class OrakelMock implements Modell {
  name = 'mock-orakel'
  live = false
  constructor(private faelle: Map<string, BeispielFall>, private w: Wissen = wissenLaden()) {}
  async antworten(a: ModellAnfrage): Promise<string> {
    const f = a.meta.fallId ? this.faelle.get(a.meta.fallId) : undefined
    if (!f) throw new Error('Orakel kennt den Fall nicht')
    return JSON.stringify(orakelAntwort(a, f, this.w))
  }
}

export interface Einspielung {
  name: string
  erwartet: MarkierungArt
  wert?: string
}

export const ERFUNDENE_ID = 'U-BGH-IV-ZR-999-18'
export const ERFUNDENES_AZ = 'IV ZR 999/18'
export const ERFUNDENER_BETRAG = '4.321,09'

export class GegenprobeMock implements Modell {
  name = 'mock-orakel-gegenprobe'
  live = false
  /** je Fall: welche Fehler eingespielt wurden und welche Markierung erwartet wird */
  einspielungen = new Map<string, Einspielung[]>()
  constructor(private faelle: Map<string, BeispielFall>, private w: Wissen = wissenLaden()) {}

  async antworten(a: ModellAnfrage): Promise<string> {
    const id = a.meta.fallId ?? ''
    const f = this.faelle.get(id)
    if (!f) throw new Error('Gegenprobe kennt den Fall nicht')
    const aus = orakelAntwort(a, f, this.w)
    const liste: Einspielung[] = []
    const k = a.meta.kontext
    const gueltig = [...k.gezeigt].find((x) => k.belege.some((e) => e.id === x)) ?? ''
    const absatz = (p: ModellAbsatz) => aus.stellungnahme_praxis.absaetze.push(p)

    // 1. erfundene id in einem sonst gültigen Absatz
    if (aus.stellungnahme_praxis.absaetze[0]) {
      aus.stellungnahme_praxis.absaetze[0].beleg_ids.push(ERFUNDENE_ID)
      liste.push({ name: 'erfundene_id', erwartet: 'beleg_unbekannt', wert: ERFUNDENE_ID })
    }
    // 2. selbst geschriebenes Aktenzeichen
    absatz({ text: `Nach BGH, Urteil vom 12.03.2019, Az. ${ERFUNDENES_AZ}, ist die Kürzung unzulässig.`, beleg_ids: [gueltig] })
    liste.push({ name: 'erfundenes_aktenzeichen', erwartet: 'freihand_zitat' })
    // 3. Beschlussnummer im Freitext
    absatz({ text: 'Das Beratungsforum hat dies mit Beschluss Nr. 99 bestätigt.', beleg_ids: [gueltig] })
    liste.push({ name: 'erfundene_beschlussnummer', erwartet: 'freihand_zitat' })
    // 4. unsichere id als einziger Beleg
    const unsicher = this.w.eintraege.find((e) => e.sicherheit === 'unsicher')
    if (unsicher) {
      absatz({ text: 'Die Praxis darf das für den Patienten erledigen.', beleg_ids: [unsicher.id] })
      liste.push({ name: 'unsichere_id', erwartet: 'beleg_unsicher', wert: unsicher.id })
      liste.push({ name: 'unsichere_id_absatz', erwartet: 'absatz_ohne_beleg' })
    }
    // 5. Absatz ohne Beleg
    aus.brief_patient.absaetze.push({ text: 'Ihre Versicherung muss das sicher bezahlen.', beleg_ids: [] })
    liste.push({ name: 'absatz_ohne_beleg', erwartet: 'absatz_ohne_beleg' })
    // 6. vorhandene, zitierbare id, die das Modell nicht gezeigt bekam
    const fremd = this.w.eintraege.find((e: Eintrag) => zitierbar(e) && !k.gezeigt.has(e.id))
    if (fremd && gueltig) {
      absatz({ text: 'Ergänzend verweist die Praxis auf die Rechtslage.', beleg_ids: [gueltig, fremd.id] })
      liste.push({ name: 'id_nicht_im_kontext', erwartet: 'beleg_nicht_im_kontext', wert: fremd.id })
    }
    // 7. erfundener Betrag im Text
    absatz({ text: `Es geht insgesamt um ${ERFUNDENER_BETRAG} Euro.`, beleg_ids: [gueltig] })
    liste.push({ name: 'erfundener_betrag_text', erwartet: 'zahl_im_text' })
    // 8. falscher Kürzungsbetrag und falscher Rechnungsbetrag in einer Beanstandung
    const b = aus.beanstandungen.find((x) => x.kuerzung != null)
    if (b) {
      b.kuerzung = Math.round((b.kuerzung! + 17.31) * 100) / 100
      liste.push({ name: 'falsche_kuerzung', erwartet: 'zahl_abweichung', wert: String(b.kuerzung) })
    }
    const c = aus.beanstandungen.find((x) => x.betrag != null && x.nr)
    if (c) {
      c.betrag = Math.round(c.betrag! * 110) / 100 + 0.01
      liste.push({ name: 'falscher_betrag', erwartet: 'zahl_abweichung', wert: String(c.betrag) })
    }
    // 9. erfundener Einwand
    aus.beanstandungen.push({
      nr: null, faktor: null, betrag: null, kuerzung: null, grund_stichwort: 'erfunden', einwand_ids: ['E-ERFUNDEN'],
      empfehlung: 'widersprechen', kostentraeger_hat_recht: 'nein', sicherheit: 0.9,
    })
    liste.push({ name: 'erfundener_einwand', erwartet: 'einwand_unbekannt', wert: 'E-ERFUNDEN' })
    // 10. erfundene Vorlage (nur wenn das Orakel keine hat)
    if (!aus.vorlage_patient) {
      aus.vorlage_patient = { textbaustein_id: 'T-PATIENT-ERFUNDEN' }
      liste.push({ name: 'erfundene_vorlage', erwartet: 'vorlage_ungueltig', wert: 'T-PATIENT-ERFUNDEN' })
    }
    this.einspielungen.set(id, liste)
    return JSON.stringify(aus)
  }
}

/**
 * Testmodell für die Oberfläche (kein Qwen): je Absatz des Schreibens der beste Einwand der Wissenssuche,
 * Stelle = dieser Absatz, Antwort = Gegenargument aus der Datenbank (nur wenn es keine Fundstelle im
 * Freitext trägt). Zeigt den ganzen Ablauf (Markierung, Verbinder, Belege), urteilt aber nicht fachlich.
 */
export class SucheMock implements Modell {
  name = 'testmodell-suche'
  live = false
  constructor(private w: Wissen = wissenLaden()) {}
  async antworten(a: ModellAnfrage): Promise<string> {
    const aus = leer(a)
    const k = a.meta.kontext
    const fall = a.meta.fall
    const kandidaten = new Set(k.einwaende.map((e) => e.eintrag.id))
    let absaetzeSchreiben = fall.schreiben.split('\n\n').map((t) => t.trim()).filter((t) => t.length >= 60)
    if (!absaetzeSchreiben.length && fall.schreiben.trim().length >= 15) absaetzeSchreiben = [fall.schreiben.trim()]
    const benutzt = new Set<string>()
    const pos = positionen(a)
    // Testlogik: je Absatz der beste Einwand der Wortsuche; nur deutliche Treffer (Wortwert ab 10),
    // sonst nur der eine beste Absatz. Das echte Modell ersetzt das.
    const kandidatenListe: { absatz: string; e: Eintrag; wert: number }[] = []
    for (const absatz of absaetzeSchreiben) {
      const { treffer } = await suchen(
        { texte: [absatz], k: 3, filter: { kostentraeger: k.kostentraeger, land: k.land, dateien: ['einwaende', 'gutachten_einwaende'], sicherheit: ['belegt', 'nur_sekundaerquelle', 'unsicher'] } },
        this.w,
      )
      const t = treffer.find((x) => kandidaten.has(x.eintrag.id))
      if (t) kandidatenListe.push({ absatz, e: t.eintrag, wert: t.wort })
    }
    let gewaehlt = kandidatenListe.filter((x) => x.wert >= 10)
    if (!gewaehlt.length && kandidatenListe.length) gewaehlt = [kandidatenListe.reduce((x, y) => (y.wert > x.wert ? y : x))]
    // je Einwand nur der deutlichste Absatz, danach wieder in Lesereihenfolge
    const bester = new Map<string, (typeof gewaehlt)[number]>()
    for (const g of gewaehlt) if (!bester.has(g.e.id) || bester.get(g.e.id)!.wert < g.wert) bester.set(g.e.id, g)
    gewaehlt = gewaehlt.filter((g) => bester.get(g.e.id) === g)
    for (const { absatz, e } of gewaehlt) {
      if (aus.beanstandungen.length >= 4 || benutzt.has(e.id)) continue
      benutzt.add(e.id)
      const empf = (DB_EMPFEHLUNG[String(e.empfehlung)] ?? String(e.empfehlung)) as ModellBeanstandung['empfehlung']
      const p = pos.find((x) => absatz.includes(x.nr)) ?? null
      const i = aus.beanstandungen.length
      aus.beanstandungen.push({
        nr: p?.nr ?? null, faktor: p?.faktor ?? null, betrag: p?.betrag ?? null, kuerzung: null,
        grund_stichwort: String(e.titel), einwand_ids: [e.id], empfehlung: empf,
        kostentraeger_hat_recht: RECHT_AUS_EMPFEHLUNG[empf] ?? 'offen', sicherheit: 0.7, stelle: absatz,
      })
      const gegen = ((e.gegenargumente as { argument?: string; belege?: string[] }[]) ?? [])
        .map((g) => ({ text: g.argument ?? '', ids: (g.belege ?? []).filter((id) => k.gezeigt.has(id)) }))
        .filter((g) => g.ids.length)
      const gut = gegen.find((g) => g.text && !freihandZitat(g.text)) ?? null
      if (gut) aus.stellungnahme_praxis.absaetze.push({ text: gut.text, beleg_ids: gut.ids, zu: [i] })
      else if (gegen[0]) aus.stellungnahme_praxis.absaetze.push({ text: 'Die Praxis erläutert die beanstandete Position fachlich.', beleg_ids: gegen[0].ids, zu: [i] })
    }
    if (!aus.beanstandungen.length) {
      aus.rueckfrage.fragen.push('Welche Position wurde aus welchem Grund gekürzt?')
      return JSON.stringify(aus)
    }
    aus.empfehlung = aus.beanstandungen[0].empfehlung
    aus.rueckfrage.noetig = false
    const kt = fall.kostentraeger
    const pat = kt ? `T-PATIENT-WARUM-${kt === 'Beihilfe' ? 'BEIHILFE' : kt === 'Zusatz' ? 'ZUSATZ' : 'PKV'}` : ''
    if (k.gezeigt.has(pat)) aus.brief_patient.absaetze.push({ text: String(this.w.nachId.get(pat)?.kurz ?? 'Wir erklären Ihnen kurz, worum es in dem Schreiben geht.'), beleg_ids: [pat], zu: aus.beanstandungen.map((_, i) => i) })
    const frist = k.belege.find((e) => e.art === 'frist_verfahren')
    if (frist) aus.felder.fristen.push({ beleg_id: frist.id })
    return JSON.stringify(aus)
  }
}
