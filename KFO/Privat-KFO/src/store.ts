import { useEffect, useState } from 'react'
import type { Einstellungen, Plan, Regler } from './types'
import { planNummer, nummerMitReihe, useAblage } from './ablage'
import { mk } from './mandant'
import { leereAufgabe } from './data/katalog'
import { leererPatient, patientMigrieren, praxisMigrieren, standardPraxis } from './stammdaten'

const KEY_PLAN = mk('privat-kfo.plan.v1')
const KEY_EINST = mk('privat-kfo.einstellungen.v1')
const KEY_LISTE = mk('privat-kfo.liste.v1')

export const STANDARD_EINSTELLUNGEN: Einstellungen = {
  praxis: standardPraxis(),
  kfoFaktor: 2.3,
  faktor: 2.3,
  roeFaktor: 1.8,
  quartale: 12,
  digitalRoentgen: true,
  gueltigMonate: 6,
  naechsteNummer: 1,
  laborName: '',
  laborPreise: {},
  mehrPreise: {},
}

export const reglerAus = (e: Einstellungen): Regler => ({ kfoFaktor: e.kfoFaktor, faktor: e.faktor, roeFaktor: e.roeFaktor, laborKlasse: 1 })

export const nummerFormat = (n: number) => planNummer('PKFO', n)

export function neuerPlan(nummer: string, einst: Einstellungen): Plan {
  return {
    nummer,
    datum: new Date().toISOString().slice(0, 10),
    patient: leererPatient(),
    diagnose: '',
    therapie: '',
    aufgabe: leereAufgabe(),
    quartale: einst.quartale,
    digitalRoentgen: einst.digitalRoentgen,
    positionen: [],
    regler: reglerAus(einst),
    bemerkung: '',
  }
}

export function planMigrieren(roh: unknown, einst: Einstellungen): Plan {
  const basis = neuerPlan(nummerFormat(einst.naechsteNummer), einst)
  if (!roh || typeof roh !== 'object') return basis
  const p = roh as Partial<Plan>
  return {
    ...basis,
    ...p,
    patient: patientMigrieren(p.patient),
    aufgabe: { ...basis.aufgabe, ...p.aufgabe },
    regler: { ...basis.regler, ...p.regler },
    positionen: Array.isArray(p.positionen) ? p.positionen : [],
    diagnose: p.diagnose ?? '',
    therapie: p.therapie ?? '',
    bemerkung: p.bemerkung ?? '',
    nummer: nummerMitReihe(p.nummer || basis.nummer),
  }
}

export function einstMigrieren(roh: unknown): Einstellungen {
  if (!roh || typeof roh !== 'object') return { ...STANDARD_EINSTELLUNGEN, praxis: praxisMigrieren(null) }
  const e = roh as Partial<Einstellungen>
  return { ...STANDARD_EINSTELLUNGEN, ...e, praxis: praxisMigrieren(e.praxis), laborPreise: e.laborPreise ?? {}, mehrPreise: e.mehrPreise ?? {} }
}

function lade(key: string): unknown | null {
  try {
    const s = localStorage.getItem(key)
    return s ? JSON.parse(s) : null
  } catch {
    return null
  }
}

export function useEinstellungen(): [Einstellungen, (e: Einstellungen) => void] {
  const [einst, setEinst] = useState<Einstellungen>(() => einstMigrieren(lade(KEY_EINST)))
  useEffect(() => {
    localStorage.setItem(KEY_EINST, JSON.stringify(einst))
  }, [einst])
  return [einst, setEinst]
}

export function usePlan(einst: Einstellungen): [Plan, (p: Plan) => void] {
  const [plan, setPlan] = useState<Plan>(() => planMigrieren(lade(KEY_PLAN), einst))
  useEffect(() => {
    localStorage.setItem(KEY_PLAN, JSON.stringify(plan))
  }, [plan])
  return [plan, setPlan]
}

export const usePlanAblage = () => useAblage<Plan>(KEY_LISTE)
