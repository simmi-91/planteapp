// Netatmo Connect: tokens, fornyelse og API-kall. Felles grensesnitt for tilkobling (#16) og klimadata (#18).
// Grensesnittet under er fast; #16 fyller inn innholdet. Andre filer skal bare bruke de eksporterte funksjonene.
import { env } from '../env';

export const NETATMO_API = 'https://api.netatmo.com';
export const NETATMO_SCOPE = 'read_station';

export class NetatmoError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Om serveren har det den trenger (verdiene selv sendes aldri til klienten) */
export const netatmoConfig = () => ({
  clientId: !!env.NETATMO_CLIENT_ID,
  clientSecret: !!env.NETATMO_CLIENT_SECRET,
  encKey: !!env.NETATMO_ENC_KEY,
});
export const netatmoConfigured = () => Object.values(netatmoConfig()).every(Boolean);

/** Redirect-adressen som må stå i Netatmo-appen */
export const netatmoRedirectUri = () => `${env.APP_URL}/api/netatmo/callback`;

/**
 * GET mot Netatmo API med brukerens token. Fornyer tokenet automatisk (og lagrer ny refresh-token).
 * Kaster NetatmoError: 409 når brukeren ikke er tilkoblet, 401 når tilkoblingen må gjøres på nytt, 502 ved andre feil.
 * Eksempel: netatmoGet(userId, '/api/getmeasure', { device_id, module_id, scale: '1day', type: 'min_temp,max_temp', ... })
 */
export async function netatmoGet<T>(userId: string, path: string, query: Record<string, string> = {}): Promise<T> {
  void userId;
  void path;
  void query;
  throw new NetatmoError(501, 'Netatmo-tilkoblingen er ikke laget ennå (oppgave #16)');
}

/** Én modul eller hovedstasjon fra getstationsdata, forenklet */
export type NetatmoModule = {
  moduleId: string;
  deviceId: string;
  name: string;
  stationName: string;
  type: string; // NAMain (hovedstasjon), NAModule1 (ute), NAModule4 (inne), …
  kind: 'inne' | 'ute';
  temperature: number | null;
  humidity: number | null;
  measuredAt: string | null; // ISO
  battery: number | null; // prosent, null for hovedstasjonen
  reachable: boolean;
};

/** Alle brukerens moduler med siste verdier (getstationsdata) */
export async function netatmoModules(userId: string): Promise<NetatmoModule[]> {
  void userId;
  throw new NetatmoError(501, 'Netatmo-tilkoblingen er ikke laget ennå (oppgave #16)');
}
