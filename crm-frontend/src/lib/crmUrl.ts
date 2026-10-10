// Stub mono-frontend : depuis la fusion allax_lead → crm-frontend, toutes les
// routes vivent dans le même HashRouter. Plus besoin d'URLs absolues vers un
// CRM séparé — on retourne des routes relatives.
//
// `<a href={SIGNIN_URL()}>` reste sémantiquement correct : avec HashRouter,
// `#/signin` est une URL valide dans la même app.

export const SIGNIN_URL = (): string => '#/signin';
export const SIGNUP_URL = (): string => '#/signin';
export const APP_URL = (): string => '#/dashboard';

export function crmUrl(path: string = '/'): string {
    const p = path.startsWith('/') ? path : `/${path}`;
    return `#${p}`;
}
