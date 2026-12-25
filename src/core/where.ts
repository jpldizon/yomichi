// Which town the player is in, kept between visits.
const KEY = 'yomichi.town';
let here = (() => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } })();
export const townHere = () => here || 'dotonbori';
/** False until they have picked a town to start in. */
export const hasTown = () => !!here;
export function setTown(t: string) { here = t; try { localStorage.setItem(KEY, t); } catch { /* private mode */ } }
