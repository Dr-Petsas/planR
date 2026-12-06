// Ablauf eines Falls: Kontext suchen → Modell (strenges JSON) → Code prüft → Texte setzen.
import { konterAusarbeiten } from './erkennen/ausarbeiten.ts'
import { kontextBauen, type Kontext } from './erkennen/kontext.ts'
import { nachrichtenBauen } from './erkennen/prompt.ts'
import { ANTWORT_SCHEMA, antwortLesen } from './erkennen/schema.ts'
import { antwortPruefen } from './entwurf/pruefen.ts'
import { briefText, RDG_HINWEIS, stellungnahmeText, vorlageAus } from './entwurf/rendern.ts'
import type { Modell } from './modell/adapter.ts'
import type { Ergebnis, FallEingabe, Markierung } from './typen.ts'
import { wissenLaden, type Wissen } from './wissen/laden.ts'

export interface Lauf {
  ergebnis: Ergebnis
  kontext: Kontext
  rohantwort: string
}

export async function fallPruefen(fall: FallEingabe, modell: Modell, opt: { w?: Wissen; fallId?: string } = {}): Promise<Lauf> {
  const w = opt.w ?? wissenLaden()
  const kontext = await kontextBauen(fall, w)
  const nachrichten = nachrichtenBauen(fall, kontext)
  let rohantwort = await modell.antworten({ nachrichten, meta: { fall, kontext, fallId: opt.fallId }, schema: ANTWORT_SCHEMA })
  let gelesen = antwortLesen(rohantwort)
  // Live-Modell liefert selten abgebrochenes JSON: einmal neu fragen statt den ganzen Fall zu verlieren
  if (modell.live && gelesen.markierungen.some((m) => m.art === 'json_ungueltig')) {
    rohantwort = await modell.antworten({ nachrichten, meta: { fall, kontext, fallId: opt.fallId }, schema: ANTWORT_SCHEMA })
    gelesen = antwortLesen(rohantwort)
  }
  const { antwort, markierungen: formFehler } = gelesen
  const ausMarkierungen: Markierung[] = []
  // Live-Modell: Konter je Beanstandung ausführlich ausarbeiten (zweiter Schritt). Mocks/Prüfstand bleiben einstufig.
  if (modell.live && antwort.beanstandungen.length && process.env.REPLYR_AUSARBEITEN !== '0') {
    const aus = await konterAusarbeiten(fall, kontext, antwort, modell)
    if (aus.absaetze.length) antwort.stellungnahme_praxis.absaetze = aus.absaetze
    ausMarkierungen.push(...aus.markierungen)
    // Das ausführliche Urteil je Einwand geht vor die grobe Einordnung des ersten Schritts (Empfehlung passt dann zum Text)
    for (const [i, u] of Object.entries(aus.urteile)) {
      const b = antwort.beanstandungen[Number(i)]
      if (!b) continue
      b.kostentraeger_hat_recht = u as typeof b.kostentraeger_hat_recht
      const gutachten = Boolean(fall.bereich) || ['einspruch_obergutachten', 'akzeptieren', 'neuer_antrag_mit_aenderungen', 'nachbesserung_anbieten'].includes(b.empfehlung)
      if (u === 'nein' && ['korrigieren', 'akzeptieren', 'patient_informieren', 'pruefen', 'neuer_antrag_mit_aenderungen'].includes(b.empfehlung)) b.empfehlung = gutachten ? 'einspruch_obergutachten' : 'widersprechen'
    }
    if (aus.vorschlaege.length) antwort.rueckfrage.fragen = [...aus.vorschlaege, ...antwort.rueckfrage.fragen].slice(0, 6)
  }
  const g = antwortPruefen(antwort, fall, kontext, w)

  const stellungnahme = stellungnahmeText(fall, g, fall.datum ?? antwort.felder.datum)
  const brief = briefText(g)
  const vorlage = vorlageAus(g.vorlage)

  const zitiert = new Set<string>()
  if (stellungnahme) for (const a of g.absaetze.stellungnahme_praxis) a.beleg_ids.forEach((id) => zitiert.add(id))
  if (brief) for (const a of g.absaetze.brief_patient) a.beleg_ids.forEach((id) => zitiert.add(id))
  if (vorlage) zitiert.add(vorlage.textbaustein_id)
  for (const f of g.fristen) zitiert.add(f.beleg_id)

  const ergebnis: Ergebnis = {
    version: 1,
    empfehlung: g.empfehlung,
    kostentraeger_hat_recht: g.kostentraeger_hat_recht,
    felder: { ...antwort.felder, kostentraeger: g.kt },
    beanstandungen: g.beanstandungen,
    rueckfrage: {
      noetig: g.empfehlung === 'rueckfrage',
      fragen: antwort.rueckfrage.fragen,
      gruende: g.rueckfrageGruende,
    },
    fristen: g.fristen,
    stellungnahme_praxis: stellungnahme ? { text: stellungnahme, absaetze: g.absaetze.stellungnahme_praxis } : null,
    brief_patient: brief ? { text: brief, absaetze: g.absaetze.brief_patient } : null,
    vorlage_patient: vorlage,
    rdg_hinweis: RDG_HINWEIS,
    markierungen: [...formFehler, ...ausMarkierungen, ...g.markierungen],
    kontext: { einwand_kandidaten: kontext.einwaende.map((e) => e.eintrag.id), beleg_ids: kontext.belege.map((e) => e.id), suche: kontext.suche },
    zitierte_ids: [...zitiert],
  }
  return { ergebnis, kontext, rohantwort }
}
