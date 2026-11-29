import { describe, expect, it } from 'vitest'
import {
  befundLesbar, bedeutungVon, dialogBefund, dialogBefundSetzen, kastenSatz, kuerzelAusText, kuerzelZeilen,
  satzMitSeite, schemaSatz, schemaVon, seitePruefen, type Kasten, type UebersichtSeite,
} from './kasten'

const befund: Kasten = {
  art: 'befund',
  titel: 'Befund',
  hinweis: 'Stimmt der Befund so?',
  text: 'Oberkiefer: es fehlt 16.',
}

describe('kastenSatz', () => {
  it('übernimmt einen unveränderten Befund als Ja', () => {
    expect(kastenSatz(befund, 'Oberkiefer: es fehlt 16.', [])).toBe('Ja, der Befund stimmt so.')
  })

  it('schickt den geänderten Befund wortwörtlich', () => {
    expect(kastenSatz(befund, 'Oberkiefer: es fehlt 16; 15 ist überkront.', [])).toBe(
      'Oberkiefer: es fehlt 16; 15 ist überkront.',
    )
  })

  it('verlangt bei einer Auswahl einen Haken', () => {
    const wahl: Kasten = {
      art: 'wahl',
      titel: 'Planart',
      gruppen: [{ frage: 'Welche Planart?', punkte: ['Kassen-HKP', 'privat'] }],
    }
    expect(kastenSatz(wahl, '', [[]])).toBeNull()
    expect(kastenSatz(wahl, '', [['Kassen-HKP']])).toBe('Kassen-HKP')
  })

  it('zeichnet den Befundsatz als Zahnschema', () => {
    expect(schemaVon('Oberkiefer: es fehlt 16.')).toEqual({ '16': 'f' })
    expect(schemaVon('Oberkiefer: es fehlen 14 bis 16; überkront: 13.')).toEqual({
      '14': 'f', '15': 'f', '16': 'f', '13': 'k',
    })
    expect(schemaVon('26 fehlt, 16 ist überkront')).toEqual({ '26': 'f', '16': 'k' })
    expect(schemaVon('Guten Tag.')).toEqual({})
  })

  it('spricht nur die geänderten Zähne', () => {
    expect(schemaSatz({ '16': 'f' }, { '16': 'f' })).toBe('Ja, der Befund stimmt so.')
    expect(schemaSatz({ '16': 'f' }, { '16': 'f', '15': 'k' })).toBe('15 ist überkront')
  })

  it('reiht mehrere Zähne an den Befund', () => {
    const beide: Kasten = {
      ...befund,
      gruppen: [{ frage: 'Welche Zähne?', punkte: ['15', '16'], mehrere: true }],
    }
    expect(kastenSatz(beide, befund.text || '', [['15', '16']])).toBe('Ja, der Befund stimmt so. 15, 16')
  })
})

describe('Befundkürzel neben dem Text', () => {
  it('stellt zum Kürzel das Wort, nie das Kürzel allein', () => {
    expect(bedeutungVon('f')).toBe('fehlender Zahn')
    expect(bedeutungVon('kw')).toBe('erneuerungsbedürftige Krone')
    expect(bedeutungVon('')).toBe('vorhanden (ohne Befund)')
    expect(bedeutungVon('zz')).toBe('unbekanntes Kürzel')
    const zeilen = kuerzelAusText('Oberkiefer: es fehlt 16; überkront: 15.')
    expect(zeilen).toEqual([
      { zahn: '16', code: 'f', bedeutung: 'fehlender Zahn' },
      { zahn: '15', code: 'k', bedeutung: 'klinisch intakte Krone' },
    ])
    expect(zeilen.every((z) => z.bedeutung.length > z.code.length)).toBe(true)
    expect(befundLesbar(kuerzelZeilen({ '26': 'kw', '16': '' }))).toBe('26: kw (erneuerungsbedürftige Krone)')
  })
})

const seite: UebersichtSeite = {
  filter: 'Berg',
  monat: '',
  sicht: '',
  anzahl: '1 von 4',
  plaene: [{ patient: 'Berg, Ida', art: 'HKP', status: 'Entwurf', nummer: '12', betrag: '1.200,00 €', bezeichnung: 'Krone 16' }],
  befunde: [{
    titel: 'Berg, Ida',
    text: 'Oberkiefer: es fehlt 16.',
    kuerzel: [{ zahn: '16', code: 'f', bedeutung: 'fehlender Zahn' }],
  }],
}

describe('KI-Zeile liest die Übersicht', () => {
  it('nimmt Befund, Kürzel und die Liste in den Satz und lässt den Auftrag hinten stehen', () => {
    const satz = satzMitSeite('Was bedeutet das Kürzel an 16?', seite)
    expect(satz).toContain('Berg, Ida')
    expect(satz).toContain('Krone 16')
    expect(satz).toContain('1 von 4')
    expect(satz).toContain('Oberkiefer: es fehlt 16.')
    expect(satz).toContain('16 f fehlender Zahn')
    expect(satz.endsWith('Was bedeutet das Kürzel an 16?')).toBe(true)
    expect(satz.indexOf('fehlender Zahn')).toBeLessThan(satz.lastIndexOf('Was bedeutet'))
  })

  it('prüft die Seite und setzt die Bedeutung neu aus dem Kürzel', () => {
    const gelesen = seitePruefen({
      ...seite,
      befunde: [{ titel: 'Berg, Ida', text: 'geändert: 15 ist überkront', kuerzel: [{ zahn: '15', code: 'k', bedeutung: 'nur das Kürzel' }] }],
    })
    expect(gelesen?.befunde[0].kuerzel).toEqual([{ zahn: '15', code: 'k', bedeutung: 'klinisch intakte Krone' }])
    expect(gelesen?.befunde[0].text).toBe('geändert: 15 ist überkront')
    expect(seitePruefen(null)).toBeNull()
    expect(seitePruefen({})).toBeNull()
  })

  it('merkt sich den offenen Befund der Übersicht', () => {
    dialogBefundSetzen({ titel: 'Berg, Ida', text: '16: f (fehlender Zahn)', kuerzel: seite.befunde[0].kuerzel })
    expect(dialogBefund()?.titel).toBe('Berg, Ida')
    dialogBefundSetzen(null)
    expect(dialogBefund()).toBeNull()
  })
})
