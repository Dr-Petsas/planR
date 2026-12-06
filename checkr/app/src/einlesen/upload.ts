// Einlesen, Betriebsweg (NICHT ANGESCHLOSSEN): echte Uploads (PDF, Scan, Foto).
//
// Geplant (Bauplan Abschnitt 3): ReplyR ruft den vorhandenen PlanR-Einlese-Dienst (Docling + PaddleOCR)
// genauso auf wie PlanR in Start/plaene-server.ts (probeEinlesen):
//   POST {PLANR_EINLESEN_URL}/einlesen?ergaenzung=immer
//   Authorization: Bearer {PLANR_EINLESEN_TOKEN}
//   multipart/form-data, Feld "datei" (blatt.pdf | .jpg | .png | .webp), höchstens 12 MB, Zeitlimit 170 s
//   Antwort: { ergaenzung: { seiten: [...] } } mit Textstücken und ihrer Lage.
// Aus den Seiten entsteht der Text für FallEingabe.schreiben; die Rechnung bzw. der HKP der Praxis
// wird genauso eingelesen und danach vom Modell in feste Felder gebracht (Positionen mit nr, faktor,
// anzahl, betrag), nie per Muster aus dem Text gezogen.
//
// Bewusst nicht gebaut: Zugang und Schlüssel. Adresse und Token kommen später aus der Umgebung des
// ReplyR-Dienstes (nie aus Dateien anderer Projekte). Bis dahin wirft der Adapter.
import type { FallEingabe } from '../typen.ts'

export interface UploadDatei {
  name: string
  mime: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp'
  bytes: Uint8Array
}

export interface EinleseAdapter {
  /** Liefert den gelesenen Text einer Datei. */
  textAus(datei: UploadDatei): Promise<string>
}

export class EinleseDienstNichtAngeschlossen implements EinleseAdapter {
  async textAus(_datei: UploadDatei): Promise<string> {
    throw new Error('Einlese-Dienst ist für ReplyR noch nicht angeschlossen (siehe src/einlesen/upload.ts).')
  }
}

/** Gerüst: Schreiben + Rechnung als Dateien → FallEingabe. Die Rechnung bleibt hier Text (plan). */
export async function eingabeAusUploads(
  adapter: EinleseAdapter,
  schreiben: UploadDatei,
  rechnung: UploadDatei | null,
  angaben: Partial<FallEingabe> = {},
): Promise<FallEingabe> {
  const text = await adapter.textAus(schreiben)
  const planText = rechnung ? await adapter.textAus(rechnung) : undefined
  return { ...angaben, schreiben: text, ...(planText ? { plan: planText } : {}) }
}
