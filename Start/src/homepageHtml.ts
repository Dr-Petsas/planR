import { logo, wortmarke } from './logo'
import { DOKU_MONAT, PAKETE, PRO_PLAN, TESTABO_PLAENE, TESTABO_TAGE } from './paket'

/** Reines Markup & Daten der öffentlichen Startseite – gemeinsam für Build-Prerendering (SSR) und Client-Hydration. */

export const CLARA_SCHRITTE = ['Befund', 'Regelversorgung', 'Festzuschuss', 'BEMA', 'GOZ', 'BEL II', 'Begründung']
export const CLARA_ZUSTAENDE = [
  { id: 'listening', zustand: 'Ich höre zu', unter: 'Patient und Befund sagen', hinweis: '„HKP für Frau Berger …“' },
  { id: 'thinking', zustand: 'Sie rechnet …', unter: 'Befund · Zuschüsse · Regler', hinweis: '' },
  { id: 'speaking', zustand: 'Sie spricht', unter: 'Plan steht · 4.380 €', hinweis: '„Soll ich ihn ins PVS geben?“' },
]

/**
 * Die Namen, die die Seite nennt, wo ein Name nötig ist: gleichrangig, daneben neutral „Anderes PVS“.
 * Die Aussage selbst lautet überall „inkl. vollständiger Anbindung an Ihr PVS“ und unterscheidet nicht nach Programm.
 * Mit id stehen nur Programme, für die die PlanR-Bridge einen Connector hat (PVS_CONNECTOR in pvs.ts).
 */
export const PVS_GENANNT = [
  { id: 'dampsoft', name: 'DS-Win', farbe: '#2f6db3' },
  { id: 'cgm-z1pro', name: 'Z1.PRO', farbe: '#0f8a6e' },
  { id: 'dens', name: 'DENSoffice', farbe: '#b3462f' },
  { id: '', name: 'Anderes PVS', farbe: '#5a6b78' },
]
const PVS_NAMEN = PVS_GENANNT.map((p) => p.name)
const PVS_BAND = ['Inkl. vollständiger Anbindung an Ihr PVS', ...PVS_NAMEN]

export const ZUSATZ = [
  { titel: 'keine', euro: 0 },
  { titel: 'Präparation', euro: 62 },
  { titel: 'Adhäsive Befestigung', euro: 148 },
  { titel: 'Digitale Abformung', euro: 205 },
  { titel: 'Funktionsdiagnostik', euro: 330 },
  { titel: 'Instrumentelle Planung', euro: 480 },
]
export const PRIVAT = [
  { titel: 'Kasse', honorar: 0, labor: 0 },
  { titel: 'Teilverblendung', honorar: 90, labor: 260 },
  { titel: 'Vollkeramik', honorar: 210, labor: 640 },
  { titel: 'Ästhetik', honorar: 260, labor: 910 },
  { titel: 'Premium', honorar: 320, labor: 1260 },
]
/** Beispiel: Brücke 14–16 und Krone 26, Kasse, Eigenlabor */
const BEMA = 740
const BEL_HOECHST = 1180
export const PLANR = PAKETE.planr_clara.monat

const symbol = (pfade: string) =>
  `<span class="hp-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${pfade}</svg></span>`
const IKONEN = {
  mikro: symbol('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3.5M8.5 20.5h7"/>'),
  regler: symbol('<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2.2"/><circle cx="15" cy="12" r="2.2"/><circle cx="8" cy="18" r="2.2"/>'),
  zahn: symbol('<path fill="currentColor" stroke="none" d="M8.2 6.2c0-2.2 1.2-3.8 2.4-3.8.8 0 1.3.8 1.6 1.5.3-.7.8-1.5 1.6-1.5 1.2 0 2.4 1.6 2.4 3.8 0 1.7-.3 3.4-.8 5-.4 1.2-1 2.3-1.8 2.3-.7 0-.9-.8-1.1-2-.2-1.3-.5-1.9-1.3-1.9s-1.1.6-1.3 1.9c-.2 1.2-.4 2-1.1 2-.8 0-1.4-1.1-1.8-2.3-.5-1.6-.8-3.3-.8-5z"/>'),
  praxis: symbol('<path d="M4 20.5V9.2L12 4l8 5.2v11.3"/><path d="M9.5 20.5v-5.2h5v5.2"/><path d="M12 8.2v3.6M10.2 10h3.6"/>'),
  tausch: symbol('<path d="M4 7h12"/><path d="M13 4l3 3-3 3"/><path d="M20 17H8"/><path d="M11 14l-3 3 3 3"/>'),
  handy: symbol('<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>'),
}

export interface Regler { zusatz: number; faktor: number; bel: number; privat: number; beb: number; plaene: number }
export const START: Regler = { zusatz: 0, faktor: 2.3, bel: 60, privat: 0, beb: 0, plaene: 20 }

export function umsatz(r: Regler): number {
  const goz = (ZUSATZ[r.zusatz].euro + PRIVAT[r.privat].honorar) * (r.faktor / 2.3)
  const bel = BEL_HOECHST * (r.bel / 100)
  const beb = PRIVAT[r.privat].labor * (1 + r.beb / 100)
  return BEMA + goz + bel + beb
}

export const PLAENE = [
  { bild: 'hkp', pfad: 'hkp', titel: 'Kassen-HKP', unter: 'Zahnersatz · BEMA, GOZ, BEL II',
    text: 'Befund, Regelversorgung, Festzuschüsse und Bonus – der Heil- und Kostenplan nach Vordruck, mit Eigenlabor und Mehrkosten.' },
  { bild: 'privat-ze', pfad: 'privat-hkp', titel: 'Privat-ZE', unter: 'Kostenvoranschlag · GOZ & BEB',
    text: 'Kronen, Brücken, Veneers und Implantatkronen für Privatpatienten – Material, Labor und Abformung gleich mit.' },
  { bild: 'implantologie', pfad: 'implantologie', titel: 'Implantologie', unter: 'GOZ, GOÄ & Analog',
    text: 'Implantate, Augmentation, Extraktion, DVT und Sedierung – mit System, Durchmesser und Länge je Implantat.' },
  { bild: 'par', pfad: 'par', titel: 'Kassen-PAR', unter: 'eFormular 5 · BEMA Teil 4',
    text: 'Parodontalstatus Blatt 1 und 2 mit Stadium und Grad, AIT, CPT und der kompletten UPT-Strecke.' },
  { bild: 'privat-par', pfad: 'privat-par', titel: 'Privat-PAR', unter: 'GOZ Abschnitt E & Analog',
    text: 'Parodontitistherapie für Privatpatienten – von der Diagnostik über die CPT bis zur UPT.' },
  { bild: 'kfo', pfad: 'kfo', titel: 'KFO', unter: 'BEMA Teil 3 · BEL II · Kasse & privat',
    text: 'Behandlungsplan mit KIG, Punkteraster für 119 und 120, Bausteinen und Mehrleistungen nach Vordruck 4d.' },
  { bild: 'kb', pfad: 'kb', titel: 'Schienen & Kieferbruch', unter: 'KB · BEMA Teil 2 · Kasse & privat',
    text: 'Aufbissbehelf, Michigan-Schiene und Kontrollen – mit der passenden BEL-II-Laborkette.' },
  { bild: 'kons', pfad: 'kons', titel: 'Privat-Kons', unter: 'Füllung, Endo, Bleaching · GOZ',
    text: 'Füllungen, Endo, Vitalerhaltung, Veneers und Bleaching als Kostenvoranschlag mit allen Zusatzleistungen.' },
  { bild: 'mkv', pfad: 'mkv', titel: 'Mehrkosten (MKV)', unter: 'Füllungen · § 28 Abs. 2 SGB V',
    text: 'Mehrkostenvereinbarung für Komposit und Inlays – der Kassenanteil wird automatisch abgezogen.' },
]

/**
 * Beispielpläne der Übertragung ins PVS. Hier stehen nur Planarten, die PlanR wirklich überträgt:
 * der Kassen-HKP und die Pläne aus PVS_PLANER in pvs.ts. PAR, KFO und Kassen-KB gehören nicht dazu.
 * Privat-ZE, MKV und Schiene sind erfundene Fälle, mit dem Rechenkern des jeweiligen Planers gerechnet;
 * die Beträge hält dort je ein Test fest (src/engine/homepageBeispiel.test.ts in ZE/Privat-HKP, KONS/MKV, KB/Privat-KB).
 */
export const RUECK_PLAENE = [
  { modul: 'hkp', art: 'HKP', text: 'Brücke 14–16, Krone 26', summe: '4.380,00 €' },
  { modul: 'privat-kv', art: 'Privat-ZE', text: 'Vollkeramikkronen 11, 21', summe: '1.223,48 €' },
  { modul: 'privat-impl', art: 'Implantat', text: 'Implantate 24, 36, 45', summe: '3.000,59 €' },
  { modul: 'kons-mkv', art: 'MKV', text: 'Kompositfüllungen 36, 37', summe: '79,72 €' },
  { modul: 'privat-kb', art: 'Schiene', text: 'Adjustierte Aufbissschiene', summe: '297,78 €' },
]

const FORMEN = '<div class="hp-formen" aria-hidden="true"><i class="f1"></i><i class="f2"></i><i class="f3"></i><i class="f4"></i><i class="f5"></i></div>'

/** Demo-HKP (Anna Berger): Brücke 14–16, Krone 26, Vollkeramik. */
const OK = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
const UK = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
type Reihe = 'TP' | 'R' | 'B'
const GEBISS: Record<number, Partial<Record<Reihe, string>>> = {
  14: { TP: 'KM', R: 'KV', B: 'ww' }, 15: { TP: 'BM', R: 'BV', B: 'f' }, 16: { TP: 'KM', R: 'KV', B: 'ww' },
  26: { TP: 'KM', R: 'K', B: 'ww' }, 46: { B: 'k' }, 36: { B: 'k' }, 38: { B: 'f' }, 48: { B: 'f' },
}
const FESTZUSCHUSS = [['2.1', '14–16', '1', '1.012,41'], ['2.7', '14, 16', '2', '205,10'], ['1.1', '26', '1', '375,52'], ['1.3', '26', '1', '63,20']]
const KOSTEN = [['BEMA-Honorar', '742,18'], ['GOZ-Honorar', '1.284,60'], ['Material- und Laborkosten', '2.353,22']]

function gebissZeilen(zaehne: number[], reihen: Reihe[], nummernZuerst: boolean): string {
  const nummern = `<tr class="hkp-nr"><th></th>${zaehne.map((z) => `<td>${z}</td>`).join('')}</tr>`
  const zeilen = reihen.map((r) => `<tr><th>${r}</th>${zaehne.map((z) => {
    const w = GEBISS[z]?.[r] ?? ''
    return `<td${w && r === 'TP' ? ' class="hkp-plan"' : ''}>${w}</td>`
  }).join('')}</tr>`).join('')
  return nummernZuerst ? nummern + zeilen : zeilen + nummern
}

const HKP_FORMULAR = `
  <div class="hkp">
    <div class="hkp-kopf">
      <div class="hkp-feld">
        <small>Krankenkasse bzw. Kostenträger</small><b>AOK Rheinland/Hamburg</b>
        <small>Name, Vorname des Versicherten</small><b>Berger, Anna</b>
        <span>geb. 14.03.1968 · Vers.-Nr. A123456789</span>
      </div>
      <div class="hkp-titel"><b>Heil- und Kostenplan</b><span>Teil 1 · Zahnersatz</span><em>Bonus 30 %</em></div>
    </div>
    <div class="hkp-abschnitt">I. Befund des gesamten Gebisses / Behandlungsplan</div>
    <table class="hkp-gebiss">
      ${gebissZeilen(OK, ['TP', 'R', 'B'], false)}
      <tr class="hkp-trenner"><td colspan="17"></td></tr>
      ${gebissZeilen(UK, ['B', 'R', 'TP'], true)}
    </table>
    <div class="hkp-unten">
      <div>
        <div class="hkp-abschnitt">II. Befunde für Festzuschüsse</div>
        <table class="hkp-tab">
          <tr><th>Befund</th><th>Zahn/Gebiet</th><th>Anz.</th><th>Betrag €</th></tr>
          ${FESTZUSCHUSS.map((z) => `<tr>${z.map((w) => `<td>${w}</td>`).join('')}</tr>`).join('')}
          <tr class="hkp-summe"><td colspan="3">Festzuschüsse gesamt</td><td>1.656,23</td></tr>
        </table>
      </div>
      <div>
        <div class="hkp-abschnitt">III. Kostenplanung</div>
        <table class="hkp-tab">
          ${KOSTEN.map(([t, w], i) => `<tr><td>${i + 1}</td><td>${t}</td><td>${w}</td></tr>`).join('')}
          <tr class="hkp-summe"><td>4</td><td>Gesamtkosten</td><td>4.380,00</td></tr>
          <tr><td>5</td><td>Festzuschüsse</td><td>−1.656,23</td></tr>
          <tr class="hkp-eigen"><td>6</td><td>Eigenanteil</td><td>2.723,77</td></tr>
        </table>
      </div>
    </div>
    <div class="hkp-fuss"><span>Zahnarztpraxis Dr. Demo · Musterstraße 1 · 40235 Düsseldorf</span><span class="hkp-stempel">${logo('PlanR-Stempel')} von Ihrer KI-Assistentin</span></div>
  </div>`

const HKP_MINI = `
  <div class="hkp hkp--mini">
    <div class="hkp-titel"><b>Heil- und Kostenplan</b><span>Teil 1 · Zahnersatz</span></div>
    <div class="hkp-feld"><b>Berger, Anna</b><span>AOK Rheinland/Hamburg · Bonus 30 %</span></div>
    <div class="hkp-abschnitt">I. Befund / Behandlungsplan</div>
    <table class="hkp-gebiss">${gebissZeilen(OK, ['TP', 'R', 'B'], false)}</table>
    <div class="hkp-abschnitt">II. Festzuschüsse</div>
    <table class="hkp-tab">
      ${FESTZUSCHUSS.map(([b, z, , w]) => `<tr><td>${b}</td><td>${z}</td><td>${w}</td></tr>`).join('')}
    </table>
    <div class="hkp-abschnitt">III. Kostenplanung</div>
    <table class="hkp-tab">
      <tr class="hkp-summe"><td>Gesamtkosten</td><td>4.380,00</td></tr>
      <tr><td>Festzuschüsse</td><td>−1.656,23</td></tr>
      <tr class="hkp-eigen"><td>Eigenanteil</td><td>2.723,77</td></tr>
    </table>
    <div class="hkp-fuss"><span class="hkp-stempel">${logo('PlanR-Stempel')} von Ihrer KI-Assistentin</span></div>
  </div>`

export const euro = (n: number) => `${Math.round(n).toLocaleString('de-DE')} €`
export const komma = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const cent = (n: number) => `${n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
export const kosten = (plaene: number, doku = false) => PLANR + plaene * PRO_PLAN + (doku ? DOKU_MONAT : 0)

/** Vergleich „Gestern / Heute“. Mit Sprachdokumentation steigen der Monatsbeitrag und die Gegenüberstellung mit. */
export function vergleich(doku: boolean): { titel: string; alt: string[]; neu: string[]; monat: number } {
  const monat = doku ? PLANR + DOKU_MONAT : PLANR
  const preis = `${monat} € im Monat, ${cent(PRO_PLAN)} je Plan`
  if (!doku) {
    return {
      titel: 'HKP outsourcen',
      monat,
      alt: ['Abgabe an einen Abrechnungsdienst', 'Tage warten, Rückfragen per Mail', 'Fremde Preislogik, verschenkter Umsatz', 'Patientendaten verlassen die Praxis'],
      neu: [preis, 'Fertig, während der Patient noch im Stuhl sitzt', 'Ihre Regler, Ihr Umsatz', 'Hosting in Deutschland, DSGVO-konform'],
    }
  }
  return {
    titel: 'HKP und Dokumentation outsourcen',
    monat,
    alt: ['HKP und Dokumentation gehen an einen Dienst', 'Bezahlung je Plan und je Eintrag', 'Tage warten, Rückfragen per Mail', 'Fremde Preislogik, verschenkter Umsatz', 'Patientendaten verlassen die Praxis'],
    neu: [preis, 'Dokumentation pauschal, kein Preis je Eintrag', 'Fertig, während der Patient noch im Stuhl sitzt', 'Ihre Regler, Ihr Umsatz', 'Hosting in Deutschland, Diktat in der Karteikarte'],
  }
}
export const punkte = (zeilen: string[]) => zeilen.map((z) => `<li>${z}</li>`).join('')

export const HTML = `
<div class="hp">
  <header class="hp-nav">
    <a class="hp-marke" href="#top"><span class="hp-logo">${logo()}</span>${wortmarke()}<small>by Pickadoc</small></a>
    <button class="hp-burger" type="button" aria-label="Menü öffnen" aria-expanded="false" aria-controls="hp-menue" data-burger><i></i><i></i><i></i></button>
    <nav id="hp-menue">
      <a href="#hkp">HKP</a>
      <a href="#plaene">Alle Pläne</a>
      <a href="#sprach-ki">Sprach-KI</a>
      <a href="#spielwiese">Kalkulator</a>
      <a href="#pvs">Ins PVS</a>
      <a href="#doku">Doku</a>
      <a href="#kette">Kette</a>
      <a href="#anyconnect">AnyConnect</a>
      <a href="#preise">Preise</a>
      <a href="#probe">HKP DEMO</a>
      <a href="#produkte">Pickadoc</a>
      <a class="hp-nav-anmelden" href="#anmelden">Anmelden</a>
    </nav>
  </header>

  <section class="hp-hero" id="top">
    <div class="hp-glow"></div>
    <div class="hp-hero-text">
      <p class="hp-eyebrow">PlanR · Heil- und Kostenpläne mit Sprach-KI</p>
      <h1>Ab sofort macht <span class="hp-verlauf">HKP erstellen</span> Spaß.</h1>
      <p class="hp-lead">Per Sprach-KI: <b>Patient nennen, Befund sagen</b> – Ihre KI-Assistentin Clara (Name frei wählbar) erstellt den HKP und errechnet den <b>maximalen Umsatz</b> Ihrer Praxis.
        Praxisindividuell – inkl. vollständiger Anbindung an Ihr PVS.</p>
      <p class="hp-gestern"><s>HKP outsourcen für teuer Geld</s> war gestern.</p>
      <div class="hp-ctas">
        <a class="hp-knopf hp-knopf-pink" href="#buchen-clara">Jetzt starten</a>
        <a class="hp-knopf" href="#sprach-ki">So geht's per Sprache</a>
      </div>
      <p class="hp-klein">Schon Kunde? <a href="#anmelden">Anmelden mit Benutzername und Passwort</a></p>
    </div>
    <div class="hp-handy">
      <div class="cc-stage">
        <div class="cc-phone" aria-label="Clara erstellt einen HKP per Sprache">
          <div class="cc-phone__notch" aria-hidden="true"></div>
          <div class="cc-flip">
            <div class="cc-flip__inner" data-clara="flip">
              <div class="cc-flip__face cc-flip__face--front">
                <div class="cc-screen cc-screen--voice clara-phone__screen" data-clara="schirm" data-state="listening">
                  <div class="cp-top">
                    <small data-clara="unter">Patient und Befund sagen</small>
                    <h4>Clara<small class="hp-frei">Name frei wählbar</small></h4>
                  </div>
                  <div class="cp-mid">
                    <div class="cp-orb-wrap">
                      <div class="cp-ring r1"></div>
                      <div class="cp-ring r2"></div>
                      <div class="cp-orb"><div class="cp-wave" aria-hidden="true"><span></span><span></span><span></span></div></div>
                    </div>
                    <div class="cp-state" data-clara="zustand">Ich höre zu</div>
                    <div class="cp-hint" data-clara="hinweis"></div>
                    <div class="cp-agents" aria-hidden="true">
                      ${CLARA_SCHRITTE.map((s) => `<span>${s}</span>`).join('')}
                    </div>
                  </div>
                  <div class="cp-mode" aria-hidden="true"><i class="is-on">🎙 Sprache</i><i>💬 Chat</i></div>
                </div>
              </div>
              <div class="cc-flip__face cc-flip__face--back">
                <div class="cc-screen hp-hkp-schirm">${HKP_MINI}</div>
              </div>
            </div>
          </div>
          <div class="cc-flip-labels" aria-hidden="true"><span class="is-voice">Clara</span><span class="is-text">HKP</span></div>
          <div class="mas-phone-dots cc-hero-dots" data-clara="punkte" aria-label="Clara Zustand">
            <button type="button" class="is-active" data-i="0" aria-label="Hört zu"></button>
            <button type="button" data-i="1" aria-label="Rechnet"></button>
            <button type="button" data-i="2" aria-label="Spricht"></button>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="hp-band" aria-label="Anbindung an Ihr Praxisverwaltungssystem">
    <div class="hp-band-label">PVS-Anbindung inklusive</div>
    <div class="hp-band-fenster">
      <div class="hp-band-spur">
        ${[...PVS_BAND, ...PVS_BAND, ...PVS_BAND, ...PVS_BAND].map((p) => `<span>${p}</span>`).join('')}
      </div>
    </div>
  </section>

  <section class="hp-buehne hp-pink" id="hkp">
    <div class="hp-buehne-innen">
      <div class="hp-buehne-bild hp-buehne-bild--pink" aria-hidden="true">
        ${FORMEN}
        <div class="hp-tablet"><div class="hp-tablet-schirm">${HKP_FORMULAR}</div></div>
        <div class="hp-schwebe">
          <small>Mit PlanR</small><b>4.380 €</b><em>+1.430 € gegenüber dem PVS-Plan</em>
          <ul><li>Festzuschüsse ermittelt</li><li>GOZ-Faktor 3,0 begründet</li><li>Mehrkostenvereinbarung bereit</li></ul>
        </div>
      </div>
      <div class="hp-buehne-text">
        <p class="hp-eyebrow">Der Heil- und Kostenplan</p>
        <h2>Ein echter HKP. In Sekunden.</h2>
        <p>Befund, Regelversorgung, Therapieplanung, Festzuschüsse und Kostenplanung – PlanR füllt den Heil- und Kostenplan komplett aus.
          Mit den Punktwerten Ihrer KZV, Ihrem Eigenlabor und Ihren Preisen.</p>
        <ul class="hp-haken">
          <li>Kassen-HKP, Privat-ZE, Implantologie, PAR, KB und KFO</li>
          <li>Festzuschüsse und Bonus automatisch</li>
          <li>HKP drucken oder fertig zurück ins PVS</li>
        </ul>
        <div class="hp-ctas">
          <a class="hp-knopf hp-knopf-voll" href="#buchen-clara" data-planr-buchen>PlanR buchen</a>
          <a class="hp-knopf" href="#spielwiese">Umsatz-Regler ausprobieren</a>
        </div>
        <p class="hp-klein">Beispiel mit Demo-Patientin.</p>
      </div>
    </div>
  </section>
  <section class="hp-buehne hp-buehne--plaene hp-pink" id="plaene">
   <div class="hp-sektion">
    <div class="hp-sektion-kopf">
      <p class="hp-eyebrow">Nicht nur HKP</p>
      <h2><em>Alle Pläne</em> Ihrer Praxis. Ein Werkzeug.</h2>
      <p>Von Zahnersatz über Implantologie, Parodontitis und Kieferorthopädie bis zur Füllung – jeder Plan mit Kassen- oder Privatlogik,
        Ihren Preisen und Ihrem Labor. Das sind echte Screenshots aus PlanR.</p>
    </div>
    <div class="hp-galerie" data-galerie>
      <div class="hp-galerie-wahl" role="tablist" aria-label="Plantyp">
        ${PLAENE.map((p, i) => `<button type="button" role="tab" data-i="${i}" aria-selected="${i === 0}"${i === 0 ? ' class="aktiv"' : ''}>
          <b>${p.titel}</b><small>${p.unter}</small></button>`).join('')}
      </div>
      <div class="hp-galerie-buehne">
        <div class="hp-galerie-formen hp-buehne-bild--pink" aria-hidden="true">${FORMEN}</div>
        <div class="hp-fenster">
          <div class="hp-fenster-kopf"><i></i><i></i><i></i><span data-galerie-pfad>planr.pickadoc.de/planer/${PLAENE[0].pfad}</span></div>
          <div class="hp-fenster-bild">
            ${PLAENE.map((p, i) => `<picture class="hp-picture"><source srcset="/bilder/planer-${p.bild}.webp" type="image/webp"><img src="/bilder/planer-${p.bild}.jpg" width="1272" height="906" alt="PlanR ${p.titel}-Planer mit Demo-Patientin"
              loading="${i === 0 ? 'eager' : 'lazy'}" decoding="async"${i === 0 ? ' class="aktiv"' : ''}></picture>`).join('')}
          </div>
        </div>
        <div class="hp-galerie-text">
          ${PLAENE.map((p, i) => `<div class="hp-galerie-eintrag${i === 0 ? ' aktiv' : ''}"${i === 0 ? '' : ' aria-hidden="true"'}>
            <b>${p.titel}</b>
            <p>${p.text}</p>
            <a class="hp-link" href="/planer/${p.pfad}/" target="_blank" rel="noopener"${i === 0 ? '' : ' tabindex="-1"'}>Planer live ausprobieren →</a>
          </div>`).join('')}
        </div>
      </div>
    </div>
   </div>
  </section>
  <section class="hp-buehne hp-buehne--sk" id="sprach-ki">
   <div class="hp-sektion hp-sprachki">
    <div class="hp-sektion-kopf">
      <p class="hp-eyebrow">HKP per Sprach-KI</p>
      <h2>Sagen Sie es Ihrer KI-Assistentin Clara (Name frei wählbar). Der Plan steht.</h2>
      <p>Kein Tippen, kein Nachschlagen, kein Abrechnungsdienst. Sie sprechen – Clara erstellt den Heil- und Kostenplan und holt das Maximum für Ihre Praxis heraus.</p>
    </div>
    <div class="hp-sk">
      <ol class="hp-schritte">
        <li><span>1</span><div><h3>Patient nennen</h3><p>„Clara, HKP für Frau Berger.“ Ihre KI-Assistentin Clara (Name frei wählbar) holt die Patientin aus Ihrem Praxissystem – Kasse, Bonus und Vorgeschichte inklusive.</p></div></li>
        <li><span>2</span><div><h3>Befund sagen</h3><p>„14 bis 16 Brücke, 26 Krone, Vollkeramik.“ Befund, Regelversorgung, Festzuschüsse und alle Positionen nach BEMA, GOZ und BEL II stehen in Sekunden.</p></div></li>
        <li><span>3</span><div><h3>Maximalen Umsatz errechnen lassen</h3><p>Ihre KI-Assistentin Clara (Name frei wählbar) schlägt Zusatzleistungen, Faktor, Eigenlabor und Privatanteil vor – mit Begründungen und Mehrkostenvereinbarung. Sie entscheiden per Regler.</p></div></li>
      </ol>
      <div class="hp-buehne-bild hp-buehne-bild--rechts" aria-hidden="true">
        ${FORMEN}
        <div class="hp-schraeg-handy">
          <div class="cc-phone">
            <div class="cc-phone__notch"></div>
            <div class="cc-screen hp-chat">
              <div class="hp-chat-kopf"><span class="hp-chat-orb"></span><div><b>Clara</b><small>Name frei wählbar</small></div></div>
              <div class="hp-sprache">
                <span class="hp-mic"><i></i><i></i><i></i><i></i><i></i></span>
                <p data-diktat></p>
              </div>
              <div class="hp-plan" data-plan>
                <div class="hp-plan-kopf"><b>HKP · Berger, Anna</b><span class="hp-pille">fertig</span></div>
                <div class="hp-plan-zeile"><span>14–16</span><span>Brücke, Vollkeramik</span></div>
                <div class="hp-plan-zeile"><span>26</span><span>Vollkeramikkrone</span></div>
                <div class="hp-plan-zeile"><span>Festzuschüsse</span><span>1.656,23 €</span></div>
                <div class="hp-plan-zeile"><span>BEMA · GOZ · BEL II</span><span>24 Positionen</span></div>
                <div class="hp-plan-summe"><span>Praxisumsatz</span><b data-demo-summe>0 €</b></div>
                <div class="hp-plan-balken"><i data-demo-balken></i></div>
                <p class="hp-chat-antwort">„Plan steht. Soll ich ihn ins PVS geben?“</p>
              </div>
              <div class="cp-mode"><i class="is-on">🎙 Sprache</i><i>💬 Chat</i></div>
            </div>
          </div>
        </div>
      </div>
    </div>
   </div>
  </section>
  <section class="hp-sektion hp-spielwiese" id="spielwiese">
    <div class="hp-sektion-kopf">
      <p class="hp-eyebrow">Spielwiese</p>
      <h2>Treiben Sie den Preis nach oben.</h2>
      <p>Dieselben Regler wie im PlanR-Planer. Beispiel: Brücke 14–16 und Krone 26, Kassenpatient, Eigenlabor.</p>
    </div>
    <div class="hp-spiel">
      <div class="hp-regler">
        <label><span>Zusätzliche GOZ-Leistungen <b data-wert="zusatz"></b></span>
          <input type="range" min="0" max="${ZUSATZ.length - 1}" step="1" data-regler="zusatz"></label>
        <label><span>GOZ-Faktor <b data-wert="faktor"></b></span>
          <input type="range" min="2.3" max="3.5" step="0.1" data-regler="faktor"></label>
        <label><span>Kasse · BEL II Eigenlabor <b data-wert="bel"></b></span>
          <input type="range" min="50" max="100" step="1" data-regler="bel"></label>
        <label><span>Kasse → Privat <b data-wert="privat"></b></span>
          <input type="range" min="0" max="${PRIVAT.length - 1}" step="1" data-regler="privat"></label>
        <label><span>Privat · BEB-Aufschlag <b data-wert="beb"></b></span>
          <input type="range" min="0" max="100" step="5" data-regler="beb"></label>
        <p class="hp-regler-hinweis" data-hinweis></p>
      </div>
      <div class="hp-ergebnis">
        <p class="hp-ergebnis-titel">Praxisumsatz für diesen Plan</p>
        <p class="hp-ergebnis-zahl" data-umsatz>0 €</p>
        <p class="hp-ergebnis-plus" data-plus></p>
        <div class="hp-meter"><i data-meter></i></div>
        <label class="hp-plaene"><span>Pläne pro Monat <b data-wert="plaene"></b></span>
          <input type="range" min="5" max="80" step="1" data-regler="plaene"></label>
        <div class="hp-monat">
          <div><small>Mehrumsatz im Monat</small><b data-monat>0 €</b></div>
          <div><small>PlanR kostet</small><b data-kosten>${cent(kosten(20))}</b></div>
        </div>
        <p class="hp-roi" data-roi></p>
        <button class="hp-link" type="button" data-zurueck>Regler zurücksetzen</button>
      </div>
    </div>
    <p class="hp-fussnote">Vereinfachte Beispielrechnung. Im Planer rechnet PlanR mit Ihren Preislisten, den Punktwerten Ihrer KZV und Ihrem Labor.
      Faktoren über 2,3 brauchen eine Begründung je Position (§ 10 GOZ) – die schlägt PlanR gleich mit vor.</p>
  </section>
  <section class="hp-sektion hp-rueck hp-pink" id="pvs">
    <div class="hp-sektion-kopf">
      <p class="hp-eyebrow">Zurück ins Praxisprogramm</p>
      <h2>Fertig geplant. Steht in <em>Ihrem PVS.</em></h2>
      <p>Freigegebene Kassen-HKP und Privatpläne für Zahnersatz, Implantologie, Kons, Mehrkosten (MKV) und Schienen schreibt PlanR
        über die PlanR-Bridge direkt in die Patientenakte Ihres eigenen Praxisverwaltungssystems – mit allen Positionen.
        Kein Abtippen, kein Export, kein offener Port. Abgerechnet wird wie gewohnt im PVS.</p>
      <p>Die vollständige Anbindung an Ihr PVS ist inklusive.</p>
    </div>
    <div class="hp-rueck-fluss" data-rueck>
      <div class="hp-rueck-planr">
        <div class="hp-rueck-kopf"><span class="hp-logo">${logo()}</span>${wortmarke()}</div>
        <div class="hp-rueck-plan">
          <small>Plan freigegeben</small>
          <div><b data-rueck-art>HKP</b> · Berger, Anna</div>
          <span data-rueck-text>${RUECK_PLAENE[0].text}</span>
          <em data-rueck-summe>${RUECK_PLAENE[0].summe}</em>
        </div>
        <span class="hp-rueck-knopf">Ins PVS übertragen ✓</span>
      </div>
      <div class="hp-rueck-bruecke" aria-hidden="true">
        <div class="hp-rueck-bahn"><span class="hp-rueck-spur"><i class="hp-rueck-paket">${logo()}</i></span></div>
        <small>PlanR-Bridge · verschlüsselt · ohne offenen Port</small>
      </div>
      <div class="hp-rueck-pvs" data-rueck-pvs style="--pvs:${PVS_GENANNT[0].farbe}">
        <div class="hp-rueck-titel"><span data-rueck-pvs-name>${PVS_GENANNT[0].name}</span><i></i><i></i><i></i></div>
        <div class="hp-rueck-akte">
          <div class="hp-rueck-patient"><b>Berger, Anna</b><small>* 18.04.1971 · AOK Rheinland/Hamburg</small></div>
          <div class="hp-rueck-reiter"><span>Stammdaten</span><span>Befund</span><span class="an">Pläne</span><span>Leistungen</span></div>
          <table>
            <thead><tr><th>Datum</th><th>Art</th><th>Inhalt</th><th>Betrag</th><th>Status</th></tr></thead>
            <tbody>
              <tr class="hp-rueck-neu"><td>13.10.2026</td><td data-rueck-z-art>HKP</td><td data-rueck-z-text>${RUECK_PLAENE[0].text}</td>
                <td data-rueck-z-summe>${RUECK_PLAENE[0].summe}</td><td><span class="hp-rueck-von">von PlanR ✓</span></td></tr>
              <tr><td>02.09.2025</td><td>PZR</td><td>Professionelle Zahnreinigung</td><td>98,00 €</td><td>abgerechnet</td></tr>
              <tr><td>12.03.2025</td><td>Kons</td><td>Füllung 46 mod</td><td>142,60 €</td><td>abgerechnet</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <ol class="hp-rueck-schritte">
      <li><b>Plan in PlanR freigeben</b><span>Am PC oder per Link am Handy.</span></li>
      <li><b>Bridge überträgt</b><span>Die PlanR-Bridge auf Ihrem Praxisserver holt den Plan verschlüsselt ab.</span></li>
      <li><b>Steht im PVS</b><span>Mit allen Positionen in der Patientenakte.</span></li>
    </ol>
  </section>
  <section class="hp-buehne hp-pink" id="doku">
    <div class="hp-buehne-innen">
      <div class="hp-buehne-text">
        <p class="hp-eyebrow">Dokumentation per Sprache</p>
        <h2>KI-Dokumentation per Headset.</h2>
        <p>Ihre KI-Assistentin Clara (Name frei wählbar) sucht den Patienten, gleicht ihn ab und schreibt Ihr Diktat als Prosa in die Akte. Direkt in Ihr PVS – ohne Kopieren und ohne Einfügen.</p>
        <ol class="hp-schritte">
          <li><span>1</span><div><h3>Akte nennen</h3><p>„Clara, ich möchte etwas dokumentieren in die Akte von Frau Berger.“ Der Name ist frei wählbar.</p></div></li>
          <li><span>2</span><div><h3>Patient abgleichen</h3><p>Ihre KI-Assistentin findet die Kartei und nennt Name und Geburtsdatum. Bei zwei Treffern fragt sie, wer gemeint ist.</p></div></li>
          <li><span>3</span><div><h3>Diktat eintragen</h3><p>„Was soll ich eintragen?“ Sie sprechen den Text. Er steht in der Karteikarte, wortgetreu.</p></div></li>
        </ol>
      </div>
      <div class="hp-buehne-bild hp-buehne-bild--pink hp-buehne-bild--rechts" aria-hidden="true">
        ${FORMEN}
        <div class="hp-doku-paar">
        <picture class="hp-picture"><source srcset="/bilder/doku-arzt.webp" type="image/webp"><img class="hp-doku-arzt" src="/bilder/doku-arzt.jpg" width="1280" height="720" loading="lazy" decoding="async" alt=""></picture>
        <article class="hp-kartei">
          <header>
            <small>Karteikarte</small>
            <b>Berger, Anna</b>
            <span>geb. 14.03.1968 · gesetzlich</span>
          </header>
          <div class="hp-kartei-eintrag">
            <small>Heute, 10:14 · KI-Assistentin</small>
            <p>Kontrolle 26. Beschwerdefrei, Krone sitzt, keine Perkussion. Nächster Recall in sechs Monaten.</p>
          </div>
          <div class="hp-kartei-eintrag hp-kartei-alt">
            <small>12.05.2026 · Kontrolle</small>
            <p>PZR. Gingiva reizlos, Mundhygiene gut.</p>
          </div>
          <footer>
            ${PVS_NAMEN.map((p) => `<span>${p}</span>`).join('')}
          </footer>
        </article>
        </div>
      </div>
    </div>
  </section>
  <section class="hp-sektion hp-kette hp-fluss hp-pink" id="kette">
    <div class="hp-sektion-kopf hp-ein">
      <p class="hp-eyebrow">Pickadoc-Ökosystem</p>
      <h2>Es gibt mehr zu entdecken <em>im Pickadoc-Ökosystem.</em></h2>
      <p>PlanR schreibt den Plan. Rundherum vergibt Pickadoc den Termin, klärt auf, holt die Unterschrift und bringt den Patienten wieder. Am Ende steht der Plan in Ihrem PVS, und dort rechnen Sie ab.</p>
    </div>
    <div class="hp-zwei hp-ein">
      <article class="hp-spalte hp-spalte-planr">
        <header>
          <small>PlanR-Abo</small>
          <h3>Das haben Sie mit PlanR.</h3>
        </header>
        <ol>
          <li>
            <h4>PlanR</h4>
            <p>Sie nennen den Patienten und sagen den Befund. PlanR schreibt den Heil- und Kostenplan: Festzuschüsse, BEMA, GOZ, BEL II und Ihr Eigenlabor. Praxisindividuell, während der Patient noch im Stuhl sitzt.</p>
          </li>
          <li>
            <h4>Genehmigung</h4>
            <p>Der Patient sieht den Plan und gibt ihn frei. Ohne dieses Ja passiert nichts weiter. Mit dem Ja ist der Plan die Grundlage für Termin, Aufklärung und Abrechnung.</p>
          </li>
          <li class="hp-ziel" id="abrechnung">
            <h4>PVS-Abrechnung</h4>
            <p>Der umgesetzte Plan steht mit allen Positionen in der Akte. Abgerechnet wird in Ihrem PVS – dort, wo Sie immer abrechnen. Hierhin kehrt der Plan am Ende zurück.</p>
          </li>
        </ol>
      </article>
      <article class="hp-spalte hp-spalte-picka">
        <header>
          <small>Pickadoc-Abo</small>
          <h3>Das kommt mit Pickadoc dazu.</h3>
        </header>
        <ol>
          <li>
            <h4>CalendR</h4>
            <p>Der freigegebene Plan wird zum Termin. CalendR sucht den Slot automatisch, schickt die SMS-Bestätigung und erinnert vor dem Besuch. Erscheint der Patient nicht, liegt die Rückmeldung im System – der Termin gilt nicht als erledigt.</p>
          </li>
          <li>
            <h4>SignR</h4>
            <p>Rechtssicherheit in jedem Behandlungsschritt. SignR legt die passenden Dokumente vor und holt die Unterschrift, bevor der Termin beginnt. Eine Ampel zeigt jederzeit, was schon unterschrieben ist und was noch fehlt.</p>
          </li>
          <li>
            <h4>ClonR</h4>
            <p>Neben der Unterschrift erklärt ClonR den Eingriff als Video, mit Ihrem Gesicht und Ihrer Stimme. Der Patient versteht die Behandlung, bevor er unterschreibt, und kehrt damit zu SignR zurück.</p>
          </li>
          <li>
            <h4>CampaignR</h4>
            <p>Aus dem Plan wird eine Ansprache. CampaignR erreicht die Patienten, die zu dieser Behandlung gehören, und zeigt Ihnen, wer das Video gesehen hat und bei wem Aufklärung oder Unterschrift noch offen sind.</p>
          </li>
          <li>
            <h4>RecallR</h4>
            <p>Nach der Behandlung bestellt RecallR automatisch wieder ein. Der Kontrolltermin wird vorgeschlagen, per SMS bestätigt und im Kalender gehalten. Wer nicht kommt, bleibt sichtbar – niemand telefoniert eine Liste ab.</p>
          </li>
        </ol>
      </article>
    </div>
    <div class="hp-bogen hp-ein" aria-hidden="true">
      <svg viewBox="0 0 1000 128" preserveAspectRatio="none">
        <defs>
          <linearGradient id="hp-bogen-farbe" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" stop-color="#ff7aa8"/>
            <stop offset="1" stop-color="#3fd8b5"/>
          </linearGradient>
        </defs>
        <path d="M860 10 C 860 108, 250 112, 168 18" fill="none" stroke="url(#hp-bogen-farbe)" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M154 36 L168 12 L188 32" fill="none" stroke="#3fd8b5" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <p>Zurück in die <b>Abrechnung</b>. Abgerechnet wird in Ihrem PVS.</p>
    </div>
  </section>
  <section class="hp-buehne hp-pink" id="anyconnect">
    <div class="hp-buehne-innen">
      <div class="hp-buehne-text">
        <p class="hp-eyebrow">AnyConnect</p>
        <h2>Eine Schnittstelle. Ihr PVS. Beide Richtungen.</h2>
        <p>AnyConnect ist die Schnittstelle von PlanR zu Ihrem Praxisverwaltungssystem und arbeitet in beide Richtungen. Sie sprechen per Headset mit Ihrer KI-Assistentin Clara (Name frei wählbar). AnyConnect holt Patient, Befund und Preise aus dem PVS und schreibt den fertigen Plan zurück in die Akte. Die vollständige Anbindung an Ihr PVS ist inklusive.</p>
        <p>Im Rahmen der Einrichtung wird die KI mit den Abrechnungen Ihrer Praxis trainiert. So tritt sie möglichst nahe an die Rechnungsstrukturen heran, die Sie schon kennen. <b>Analogpositionen und eigene Laborpositionen werden gescannt.</b> PlanR lernt, damit zu arbeiten, und setzt sie in den nächsten Plänen so ein, wie Ihre Praxis sie abrechnet.</p>
        <ul class="hp-haken">
          <li>Hin: Patient, Befund, Preise und Ihre eigenen Positionen</li>
          <li>Zurück: der freigegebene Plan, mit allen Positionen in der Akte</li>
          <li>Analog- und Laborpositionen werden mitgelernt, nicht nachgetragen</li>
        </ul>
      </div>
      <div class="hp-buehne-bild hp-buehne-bild--pink" aria-hidden="true">
        ${FORMEN}
        <div class="hp-any">
          <div class="hp-any-kopf">
            <svg viewBox="0 0 220 220" aria-hidden="true">
              <path d="M48 108c0-38 28-66 62-66s62 28 62 66" fill="none" stroke="#ffd0e2" stroke-width="16" stroke-linecap="round"/>
              <rect x="28" y="96" width="36" height="58" rx="16" fill="#fff"/>
              <rect x="156" y="96" width="36" height="58" rx="16" fill="#fff"/>
              <rect x="34" y="104" width="24" height="42" rx="12" fill="#071a1f"/>
              <rect x="162" y="104" width="24" height="42" rx="12" fill="#071a1f"/>
              <path d="M174 154c18 8 28 24 24 42" fill="none" stroke="#3fd8b5" stroke-width="8" stroke-linecap="round"/>
              <circle cx="190" cy="198" r="10" fill="#ff7aa8"/>
            </svg>
            <span>Sprache</span>
          </div>
          <article class="hp-any-schirm s1"><b>DS-Win</b><small>Berger, Anna · Akte</small><i></i><i></i></article>
          <article class="hp-any-schirm s2"><b>Z1.PRO</b><small>HKP 14–16 · zurück</small><i></i><i></i></article>
          <article class="hp-any-schirm s3"><b>DENSoffice</b><small>Eigenes Labor · BEB</small><i></i><i></i></article>
          <article class="hp-any-schirm s4"><b>Anderes PVS</b><small>Analogposition · GOZ</small><i></i><i></i></article>
          <article class="hp-any-schirm s5"><b>Z1.PRO</b><small>Befund · 01</small><i></i><i></i></article>
          <article class="hp-any-schirm s6"><b>DS-Win</b><small>Preise · Katalog</small><i></i><i></i></article>
        </div>
      </div>
    </div>
  </section>
  <section class="hp-sektion hp-connect" id="connect">
    <div class="hp-connect-box">
      <div class="hp-connect-text">
        <p class="hp-eyebrow">Die Brücke</p>
        <h2>Heute verbinden. Morgen mehr Umsatz.</h2>
        <p>PlanR verbindet sich mit Ihrem Praxissystem – ohne offenen Port, ohne IT-Projekt.
          Exportieren Sie Ihre ersten HKP und sehen Sie schwarz auf weiß, <b>wie viel mehr Umsatz PlanR aus denselben Befunden holt.</b></p>
        <ol class="hp-connect-schritte">
          <li><b>Bridge installieren</b><span>Die PlanR-Bridge kommt auf Ihren Praxisserver. Die Verbindung baut sie selbst auf.</span></li>
          <li><b>Erste HKP holen</b><span>Ihre vorhandenen Pläne kommen direkt aus dem PVS in PlanR.</span></li>
          <li><b>Mehrumsatz sehen</b><span>Regler ziehen, Differenz ablesen – und den besseren Plan zurück ins PVS geben.</span></li>
        </ol>
        <div class="hp-ctas">
          <a class="hp-knopf hp-knopf-pink" href="#buchen-clara">Jetzt starten</a>
          <a class="hp-knopf" href="#buchen-clara">Jetzt buchen</a>
        </div>
      </div>
      <div class="hp-connect-bild" aria-hidden="true">
        <div class="hp-connect-pvs">${PVS_NAMEN.map((p) => `<span>${p}</span>`).join('')}</div>
        <div class="hp-connect-linie"><i></i></div>
        <div class="hp-connect-planr"><span class="hp-logo">${logo()}</span>${wortmarke()}</div>
        <div class="hp-connect-vergleich">
          <div><small>HKP wie im PVS</small><b>2.950 €</b></div>
          <div class="hp-connect-mehr"><small>Mit PlanR</small><b>4.380 €</b><em>+1.430 €</em></div>
        </div>
      </div>
    </div>
  </section>
  <section class="hp-sektion hp-fluss" id="funktionen">
    <div class="hp-stroeme" aria-hidden="true"><span></span><span></span><span></span><span class="mobil"></span><span class="mobil"></span><span class="mobil"></span></div>
    <div class="hp-sektion-kopf hp-ein">
      <p class="hp-eyebrow">Was PlanR kann</p>
      <h2>Alles, wofür Sie bisher einen Abrechnungsdienst bezahlt haben.</h2>
    </div>
    <div class="hp-karten">
      <article class="hp-ein"><h3>${IKONEN.mikro}<span>Diktieren statt tippen</span></h3>
        <p>„Clara, HKP für Frau Berger: 14 bis 16 Brücke, 26 Krone.“ Der Name ist frei wählbar. Befund, Regelversorgung, Festzuschüsse und Positionen stehen in Sekunden.</p></article>
      <article class="hp-ein"><h3>${IKONEN.regler}<span>Regler für maximalen Umsatz</span></h3>
        <p>Zusatzleistungen, GOZ-Faktor, Eigenlabor und Privatanteil per Schieberegler – mit Begründungen und Mehrkostenvereinbarung.</p></article>
      <article class="hp-ein"><h3>${IKONEN.zahn}<span>Alle Pläne Ihrer Praxis</span></h3>
        <p>Kassen-HKP, Privat-ZE, Implantologie, PAR, Kieferbruch und Schienen, KFO sowie Kons und Mehrkosten – ein Werkzeug für alles.</p></article>
      <article class="hp-ein"><h3>${IKONEN.praxis}<span>Praxisindividuell</span></h3>
        <p>Ihre Preislisten, Ihr Eigenlabor-Katalog, BEL II für jede KZV und tagesaktuelle Punktwerte. Ihr Stil, nicht der vom Dienstleister.</p></article>
      <article class="hp-ein"><h3>${IKONEN.tausch}<span>Zurück ins PVS</span></h3>
        <p>Pläne aus dem Praxisprogramm holen und fertig zurückgeben – über die PlanR-Bridge, ohne offenen Port am Praxisserver.</p></article>
      <article class="hp-ein"><h3>${IKONEN.handy}<span>Freigabe am Handy</span></h3>
        <p>Plan per Link prüfen, Regler nachziehen, freigeben. Praxisgemeinschaften sehen jeweils nur ihre eigenen Pläne.</p></article>
    </div>
  </section>
  <section class="hp-sektion hp-vergleich hp-fluss">
    <div class="hp-stroeme" aria-hidden="true"><span></span><span></span><span class="mobil"></span><span class="mobil"></span></div>
    <div class="hp-vs">
      <div class="hp-vs-alt hp-ein">
        <h3>Gestern: <span data-vs-titel>${vergleich(false).titel}</span></h3>
        <ul data-vs-alt>${punkte(vergleich(false).alt)}</ul>
      </div>
      <div class="hp-vs-neu hp-ein">
        <h3>Heute: PlanR</h3>
        <ul data-vs-neu>${punkte(vergleich(false).neu)}</ul>
      </div>
    </div>
    <label class="hp-doku-wahl">
      <input type="checkbox" data-doku-dazu>
      <span><b>KI-Sprachdokumentation dazubuchen</b> – ${DOKU_MONAT} € im Monat, kein Preis je Eintrag. Der Monatsbeitrag wird dann ${PLANR + DOKU_MONAT} €.</span>
    </label>
  </section>
  <section class="hp-sektion hp-fluss" id="preise">
    <div class="hp-stroeme" aria-hidden="true"><span></span><span></span><span class="mobil"></span><span class="mobil"></span></div>
    <div class="hp-sektion-kopf hp-ein">
      <p class="hp-eyebrow">Preise</p>
      <h2>Ein Plan, der sich ab dem ersten HKP rechnet.</h2>
      <p>Alle Preise netto zzgl. USt. Der Monatsbeitrag ist jederzeit zum Monatsende kündbar.</p>
    </div>
    <div class="hp-tiers">
      <article class="hp-tier hp-tier-top hp-ein">
        <span class="hp-band-tag">PlanR</span>
        <h3>PlanR</h3>
        <p class="hp-preis"><b data-planr-monat>${PLANR} €</b> / Monat</p>
        <p class="hp-volumen" data-planr-hinweis hidden></p>
        <p class="hp-volumen">+ <b>${cent(PRO_PLAN)}</b> je erstelltem Plan</p>
        <ul><li>Alle Pläne erstellen</li><li>Inkl. vollständiger Anbindung an Ihr PVS</li><li>Ihre KI-Assistentin Clara (Name frei wählbar) legt die Pläne per Sprache an</li></ul>
        <a class="hp-knopf hp-knopf-voll" href="#buchen-clara" data-planr-buchen>PlanR buchen</a>
      </article>
      <a class="hp-klammer hp-ein" href="#buchen-test">
        <span class="hp-klammer-arm" aria-hidden="true"></span>
        <span class="hp-klammer-kern">
          <b>${TESTABO_TAGE} Tage testen</b>
          <small>${TESTABO_PLAENE} Pläne inklusive</small>
        </span>
        <span class="hp-klammer-arm" aria-hidden="true"></span>
      </a>
      <article class="hp-tier hp-ein">
        <span class="hp-band-tag hp-band-mint">Upgrade</span>
        <h3>KI-Sprachdokumentation</h3>
        <p class="hp-preis"><b>89 €</b> / Monat</p>
        <p class="hp-volumen"><b>Kein</b> Preis je Eintrag</p>
        <ul><li>Diktat per Headset in die Karteikarte</li><li>Direkt in Ihr PVS</li><li>Zusätzlich zu PlanR</li><li>Bei Pickadoc MAS schon enthalten</li></ul>
        <button class="hp-knopf" type="button" data-doku-knopf aria-pressed="false">Als Upgrade dazubuchen</button>
      </article>
      <article class="hp-tier hp-tier-mas hp-ein">
        <h3>Pickadoc MAS</h3>
        <p class="hp-preis"><b>PlanR inklusive</b></p>
        <p class="hp-volumen"><b>Unbegrenzt</b> Pläne erstellen</p>
        <ul><li>Ihre KI-Assistentin Clara (Name frei wählbar) als Leitstelle Ihrer Praxis</li><li>Acht KI-Spezialistinnen: Telefon, Recall, Post, QM, Doku, Abrechnung</li><li>Dokumentation per Sprache ist enthalten</li><li>PlanR direkt in Sophie, ohne zweite Anmeldung</li><li>Unbegrenzt Pläne, ohne Preis je Plan</li></ul>
        <a class="hp-knopf" href="https://pickadoc.ai" target="_blank" rel="noopener">Auf pickadoc.ai ansehen</a>
      </article>
    </div>
  </section>
  <section class="hp-sektion hp-produkte hp-fluss" id="produkte">
    <div class="hp-stroeme" aria-hidden="true"><span></span><span></span><span class="mobil"></span><span class="mobil"></span><span class="mobil"></span></div>
    <div class="hp-sektion-kopf hp-ein">
      <p class="hp-eyebrow">Ein Pickadoc-Produkt</p>
      <h2>Brauchen Sie mehr?</h2>
      <p>PlanR ist erst der Anfang. Für jede Aufgabe in Ihrer Praxis hat Pickadoc eine KI-Kollegin – einzeln oder im Paket CORE, Frontdesk und MAS.</p>
    </div>
    <div class="hp-karten hp-karten-produkte">
      <article class="hp-ein"><small>Online-Termine</small><h3>CalendR</h3><p>Die beste Alternative zu Doctolib für Zahnärzte: Online-Buchung, Praxiskalender und Erinnerungen.</p></article>
      <article class="hp-ein"><small>Aufklärung &amp; Unterschrift</small><h3>SignR</h3><p>Aufklärungs-KI und digitale Unterschriften – Bögen am Tablet erklären, unterschreiben, ablegen.</p></article>
      <article class="hp-ein"><small>KI-Videos</small><h3>ClonR</h3><p>Videos mit Ihrem Gesicht und Ihrer Stimme – für Aufklärung, Website und Social Media, ohne Drehtag.</p></article>
      <article class="hp-ein"><small>CallR · Telefon-KI eingehend</small><h3>Bianca</h3><p>Nimmt jeden Anruf an, vergibt Termine und beantwortet Fragen – rund um die Uhr.</p></article>
      <article class="hp-ein"><small>CallR · Telefon-KI ausgehend</small><h3>Lisa</h3><p>Ruft für Sie heraus: Recall, Terminerinnerungen und Rückrufe.</p></article>
      <article class="hp-ein"><small>Post-KI</small><h3>Nadine</h3><p>Liest Briefe, E-Mails und Faxe, sortiert sie zu und bereitet Antworten vor.</p></article>
      <article class="hp-ein"><small>Abrechnungs-KI</small><h3>Sophie</h3><p>Prüft die Abrechnung und findet vergessene Leistungen. PlanR läuft direkt in Sophie.</p></article>
      <article class="hp-ein"><small>KI-Assistentin · Name frei wählbar</small><h3>Clara</h3><p>Ihre KI-Assistentin Clara (Name frei wählbar). Sie kennt die Praxis und ruft die richtige Kollegin.</p></article>
      <article class="hp-ein"><small>QM-KI</small><h3>Julia</h3><p>Qualitätsmanagement, Hygiene und Begehungen – Dokumente immer aktuell.</p></article>
      <article class="hp-ein"><small>Arbeitszeit-KI</small><h3>Marie</h3><p>Erfasst Arbeitszeiten und behält Urlaub und Dienstplan im Blick.</p></article>
      <article class="hp-ein"><small>Sprechzimmer-KI</small><h3>Lena</h3><p>Hört bei der Behandlung mit und schreibt die Dokumentation für Sie.</p></article>
      <article class="hp-ein"><small>Empfang</small><h3>Self-Check-in</h3><p>Patienten melden sich an der Stele selbst an – Karte stecken, Anamnese ausfüllen, fertig.</p></article>
    </div>
    <p class="hp-mitte"><a class="hp-knopf" href="https://pickadoc.ai" target="_blank" rel="noopener">Alle Produkte auf pickadoc.ai</a></p>
  </section>
  <section class="hp-sektion hp-kontakt hp-fluss" id="kontakt">
    <div class="hp-stroeme" aria-hidden="true"><span></span><span></span><span class="mobil"></span><span class="mobil"></span></div>
    <div class="hp-sektion-kopf hp-ein">
      <h2>PlanR für Ihre Praxis</h2>
      <p>Online buchen in fünf Minuten – Stammdaten, KZV, SEPA-Mandat, Passwort. Danach anmelden: Der Einrichtungsassistent führt Sie durch die Einrichtung für Ihr PVS.</p>
    </div>
    <div class="hp-kontakt-wege hp-ein">
      <a class="hp-knopf hp-knopf-voll" href="#buchen-clara">Jetzt online buchen</a>
      <a class="hp-knopf" href="#buchen-test">${TESTABO_TAGE} Tage testen</a>
      <a class="hp-knopf" href="mailto:info@pickadoc.de?subject=PlanR%20buchen">E-Mail schreiben</a>
      <a class="hp-knopf" href="tel:+4921130293035">0211 3029 3035</a>
      <a class="hp-knopf" href="https://wa.me/491776004600" target="_blank" rel="noopener">WhatsApp</a>
    </div>
  </section>

  <footer class="hp-fuss">
    <p>PlanR ist ein Produkt der Pickadoc GmbH. Der Monatsbeitrag ist jederzeit zum Monatsende kündbar.</p>
    <address><b>Pickadoc GmbH</b><br>Medical Center · c/o Dr. Petsas<br>Luise-Rainer-Str. 6–10, 40235 Düsseldorf<br><a href="tel:+4921130293035">0211 3029 3035</a> · <a href="mailto:info@pickadoc.de">info@pickadoc.de</a></address>
    <nav>
      <a href="https://pickadoc.ai/impressum.html" target="_blank" rel="noopener">Impressum</a>
      <a href="https://pickadoc.ai/datenschutz.html" target="_blank" rel="noopener">Datenschutz</a>
      <a href="https://pickadoc.ai/agb.html" target="_blank" rel="noopener">AGB</a>
      <a href="#" data-einwilligung hidden>Cookie-Einstellungen</a>
      <a href="#kontakt">Kontakt</a>
      <a href="#anmelden">Anmelden</a>
    </nav>
  </footer>
  <button class="hp-hoch" type="button" aria-label="Nach oben" data-hoch>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </button>
</div>`

export const homepageHtml = () => HTML
