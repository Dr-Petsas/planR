import { generateKeyPairSync, sign } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { mandantZurPraxis, tokenPruefen } from '../src/api/pickadoc.ts'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' }
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
function token(inhalt: Record<string, unknown>, kid = 'k1') {
  const kopf = b64({ alg: 'RS256', kid })
  const rumpf = b64(inhalt)
  return `${kopf}.${rumpf}.${sign('RSA-SHA256', Buffer.from(`${kopf}.${rumpf}`), privateKey).toString('base64url')}`
}
const jetzt = Date.now()
const gut = { aud: 'docgenda', iss: 'https://securetoken.google.com/docgenda', exp: jetzt / 1000 + 600, iat: jetzt / 1000 - 10, sub: 'u1', clientId: 'C1', role: 'admin', email: 'A@B.DE', name: 'Dr. Test' }
const schluessel = async () => [jwk]

describe('Pickadoc-Anmeldung in ReplyR', () => {
  it('nimmt ein gültiges Praxis-Token mit der Praxis aus dem Konto', async () => {
    expect(await tokenPruefen(token(gut), schluessel, jetzt)).toMatchObject({ uid: 'u1', clientId: 'C1', email: 'a@b.de' })
  })
  it('lehnt fremdes Projekt, abgelaufene, Patienten-Konten, fremden Schlüssel und Konten ohne Praxis ab', async () => {
    expect(await tokenPruefen(token({ ...gut, aud: 'anders' }), schluessel, jetzt)).toBeNull()
    expect(await tokenPruefen(token({ ...gut, exp: jetzt / 1000 - 100 }), schluessel, jetzt)).toBeNull()
    expect(await tokenPruefen(token({ ...gut, role: 'patient' }), schluessel, jetzt)).toBeNull()
    expect(await tokenPruefen(token(gut, 'k2'), schluessel, jetzt)).toBeNull()
    expect(await tokenPruefen(token({ ...gut, clientId: '' }), schluessel, jetzt)).toBeNull()
    const [k, r] = token(gut).split('.')
    expect(await tokenPruefen(`${k}.${r}.${'a'.repeat(40)}`, schluessel, jetzt)).toBeNull()
  })
  it('Ablage: die fest eingerichtete Praxis behält ihren Ordner, andere bekommen einen eigenen', () => {
    const env = { REPLYR_PLANR_CLIENT: 'MEe4ZQ', REPLYR_MANDANT: 'praxis' }
    expect(mandantZurPraxis('MEe4ZQ', env)).toBe('praxis')
    expect(mandantZurPraxis('Andere_Praxis1', env)).toBe('p-anderepraxis1')
  })
})
