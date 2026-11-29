/** Dieselbe Summenzeile wie im HKP: Gesamtkosten fett links, rechts zwei Beträge. */

export function Summenkopf({ gesamt, honorar, labor, euro, laborName = 'Labor' }: {
  gesamt: number
  honorar: number
  labor: number
  euro: (n: number) => string
  laborName?: string
}) {
  return (
    <div className="summenkopf bildschirm" aria-live="polite">
      <div className="sk-haupt">
        <span>Gesamtkosten</span>
        <b>{euro(gesamt)}</b>
      </div>
      <div className="sk-neben">
        <span>Honorar</span>
        <b>{euro(honorar)}</b>
      </div>
      <div className="sk-neben">
        <span>{laborName}</span>
        <b>{euro(labor)}</b>
      </div>
    </div>
  )
}
