// Gemeinsame Typen von ReplyR. Feldnamen folgen der Wissensbasis (checkr/wissen/README.md)
// und den Prüfstand-Fällen (checkr/beispiele/README.md).

export type Sicherheit = 'belegt' | 'nur_sekundaerquelle' | 'unsicher'
export type Kostentraeger = 'PKV' | 'Beihilfe' | 'Zusatz' | 'GKV' | 'Privatpatient'
export type Land = 'Bund' | 'NRW' | 'Bayern' | 'BW'

/** Ein Eintrag der Wissensbasis. Nur die Grundfelder sind typisiert, der Rest bleibt offen. */
export interface Eintrag {
  id: string
  art: string
  titel: string
  kurz: string
  text: string
  quelle_name: string
  quelle_url: string
  stand_datum: string
  sicherheit: Sicherheit
  einwand_ids?: string[]
  gebuehren_nr?: string[]
  tags?: string[]
  [feld: string]: unknown
}

/**
 * Empfehlungen. Kürzungsschreiben: widersprechen, pruefen, korrigieren, patient_informieren.
 * Gutachten (beispiele/README, zweite Säule): einspruch_obergutachten, nachbesserung_anbieten,
 * neuer_antrag_mit_aenderungen, akzeptieren, einsicht_202_vvg, patient_informieren. Beide: rueckfrage.
 */
export const EMPFEHLUNGEN = [
  'einspruch_obergutachten', 'widersprechen', 'nachbesserung_anbieten', 'neuer_antrag_mit_aenderungen', 'pruefen', 'akzeptieren',
  'korrigieren', 'einsicht_202_vvg', 'patient_informieren', 'rueckfrage',
] as const
export type Empfehlung = (typeof EMPFEHLUNGEN)[number]

export const RECHT_WERTE = ['ja', 'nein', 'teilweise', 'offen'] as const
export type KostentraegerHatRecht = (typeof RECHT_WERTE)[number]

export interface Position {
  nr: string
  faktor: number | null
  anzahl?: number
  betrag: number
  zahn?: number
  begruendung?: string
  bezeichnung?: string
}

/** Vereinfachter Plan (beispiele/README, zweite Säule): Felder je Planart, optional positionen. */
export interface Plan {
  art?: string
  positionen?: Position[]
  [feld: string]: unknown
}

export interface Rechnung {
  datum?: string
  positionen: Position[]
  summe?: number
  kuerzung?: number
}

/**
 * Was ReplyR zu einem Fall bekommt: Text des Schreibens bzw. Gutachtens, die eigene Rechnung
 * bzw. der eigene Plan, kurze Angaben der Praxis. Nie die Erwartung aus dem Prüfstand.
 */
export interface FallEingabe {
  schreiben: string
  rechnung?: Rechnung
  /** Bei Gutachten: der eigene Plan (HKP, PAR, KFO, KB …) als Text oder Objekt; mit positionen wie rechnung. */
  plan?: Plan | string
  praxis_kontext?: string
  /** Angaben, die die Praxis beim Hochladen wählt (Bauplan Abschnitt 2). Optional. */
  kostentraeger?: Kostentraeger
  land?: Land
  datum?: string
  adressat?: 'patient' | 'praxis'
  bereich?: string
  /** Tonlage der Briefe aus den Einstellungen: 1 sehr verbindlich … 5 sehr bestimmt. */
  ton?: number
}

// ---- Modellantwort (strenges JSON, siehe erkennen/schema.ts) ----

export interface ModellBeanstandung {
  nr: string | null
  faktor: number | null
  betrag: number | null
  kuerzung: number | null
  grund_stichwort: string
  einwand_ids: string[]
  empfehlung: Empfehlung
  kostentraeger_hat_recht: KostentraegerHatRecht
  sicherheit: number
  /** Wörtliche Stelle aus dem Schreiben, auf die sich die Beanstandung bezieht (für die Markierung im Original). */
  stelle?: string | null
}

export interface ModellAbsatz {
  text: string
  beleg_ids: string[]
  /** Nummern (ab 0) der Beanstandungen, auf die dieser Absatz antwortet (Verbinder in der Oberfläche). */
  zu?: number[]
  /** Vom Code gebauter Absatz (Ergebnis-Satz), nie vom Modell: braucht keinen Beleg. */
  vomCode?: true
}

export interface ModellAntwort {
  felder: {
    absender_art: string | null
    kostentraeger: Kostentraeger | null
    land: Land | null
    datum: string | null
    fristen: { beleg_id: string }[]
  }
  beanstandungen: ModellBeanstandung[]
  empfehlung: Empfehlung
  rueckfrage: { noetig: boolean; fragen: string[] }
  stellungnahme_praxis: { absaetze: ModellAbsatz[] }
  brief_patient: { absaetze: ModellAbsatz[] }
  vorlage_patient: { textbaustein_id: string } | null
}

// ---- Ergebnis der Pipeline ----

export type MarkierungArt =
  | 'beleg_unbekannt' // id gibt es in der Wissensbasis nicht (erfunden)
  | 'beleg_unsicher' // sicherheit "unsicher" oder veraltet/aufgehoben/offen: nie zitierbar
  | 'beleg_nicht_im_kontext' // id gibt es, das Modell hat sie aber nicht gezeigt bekommen
  | 'beleg_passt_nicht' // anderer Kostenträger oder anderes Land
  | 'absatz_ohne_beleg' // Absatz gestrichen
  | 'freihand_zitat' // Modell schrieb selbst Paragraph/Aktenzeichen/Beschluss-Nr.: Absatz gestrichen
  | 'zahl_abweichung' // Zahl/Betrag des Modells steht nicht in Schreiben/Rechnung
  | 'zahl_im_text' // Zahl im Absatztext ohne Deckung in Eingabe oder Gebührenverzeichnis
  | 'gebuehr_abweichung' // Rechnungsbetrag weicht vom Gebührenverzeichnis ab (Hinweis)
  | 'einwand_unbekannt' // Einwand-id gibt es nicht oder war kein Kandidat
  | 'feld_fehlt' // Pflichtfeld fehlt oder ungültig
  | 'geringe_sicherheit'
  | 'empfehlung_abweichend' // Gesamtempfehlung des Modells passt nicht zu den Teilen
  | 'kostentraeger_abweichend'
  | 'vorlage_ungueltig'
  | 'sekundaerquelle' // nur Hinweis: vorsichtig formulieren
  | 'einwand_unsicher' // Einordnung in einen "unsicher"-Einwand: fachlich prüfen, nie zitieren
  | 'json_ungueltig'
  | 'urteil_geprueft' // eigener Prüfschritt fürs Urteil (Protokoll in detail)
  | 'satz_gestrichen' // zweiter Schritt: Satz aus dem Konter entfernt (Grund in detail)
  | 'stelle_nicht_gefunden' // angegebene Stelle steht so nicht im Schreiben: Markierung entfällt

export interface Markierung {
  art: MarkierungArt
  ort: string
  detail: string
  wert?: string
}

export interface FertigerAbsatz {
  text: string
  beleg_ids: string[]
  zu?: number[]
  zitate: string[]
  hinweise: string[]
}

export interface FertigeBeanstandung extends ModellBeanstandung {
  empfehlung_datenbank: string[]
  wann_berechtigt: string[]
}

export interface Ergebnis {
  version: 1
  empfehlung: Empfehlung
  kostentraeger_hat_recht: KostentraegerHatRecht
  felder: ModellAntwort['felder']
  beanstandungen: FertigeBeanstandung[]
  rueckfrage: { noetig: boolean; fragen: string[]; gruende: string[] }
  fristen: { beleg_id: string; titel: string; frist: string }[]
  stellungnahme_praxis: { text: string; absaetze: FertigerAbsatz[] } | null
  brief_patient: { text: string; absaetze: FertigerAbsatz[] } | null
  vorlage_patient: { textbaustein_id: string; titel: string; text: string; hinweis: string } | null
  rdg_hinweis: string
  markierungen: Markierung[]
  kontext: { einwand_kandidaten: string[]; beleg_ids: string[]; suche: 'vektor+wort' | 'wort' }
  /** ids, die am Ende in einem Text zitiert sind. */
  zitierte_ids: string[]
}
