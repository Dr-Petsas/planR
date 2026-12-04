// Ersatz für React im Engine-Bundle (MAS): befund01.ts braucht React nur für die Live-Anzeige im Browser.
export const useSyncExternalStore = <T>(_abo: unknown, lesen: () => T): T => lesen()
// planNeu.ts → ablage.ts holt seit der Ablage-Umstellung React-Hooks (nur im Browser benutzt); im Engine-Bundle
// werden sie nie aufgerufen, müssen aber als Export existieren, sonst bricht der Bau ab.
const nurBrowser = (): never => { throw new Error('React-Hook im Engine-Bundle aufgerufen') }
export const useCallback = nurBrowser
export const useEffect = nurBrowser
export const useRef = nurBrowser
export const useState = nurBrowser
