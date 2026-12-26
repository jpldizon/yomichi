// What you carry for the trains: an IC card with money on it, a paper ticket, and where you went in.
// The card takes the fare when you leave, as in real life, so it's up to you to check you have enough.
import { fare, station } from './rail';

/** A reserved Shinkansen seat: fare ticket and express ticket together. */
export interface ShinTicket { from: string; to: string; no: number; dep: string; arr: string; car: number; row: number; seat: 'D' | 'E'; used?: boolean; bento?: string }
export interface Purse { shin?: ShinTicket | null; ic: number | null; ticket: { from: string; yen: number } | null; /** past the gates: how and where you went in */ inside: { by: 'ic' | 'ticket'; from: string } | null; /** null: money doesn't run out yet (there is no way to earn it) */ cash: number | null }
const KEY = 'yomichi.purse';
const fresh = (): Purse => ({ ic: null, ticket: null, inside: null, cash: null });
let purse: Purse = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Purse> }; } catch { return fresh(); } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(purse)); } catch { /* private mode */ } };
export const purseNow = (): Readonly<Purse> => purse;
export function setPurse(p: Partial<Purse>) { purse = { ...purse, ...p }; save(); }
export const resetPurse = () => { purse = fresh(); save(); };
/** Pay cash. False when you can't. */
export function pay(yen: number): boolean { if (purse.cash === null) return true; if (purse.cash < yen) return false; setPurse({ cash: purse.cash - yen }); return true; }

export const CARD_PRICE = 2000, CARD_DEPOSIT = 500, CARD_MAX = 20000, CHARGES = [1000, 2000, 3000, 5000];
export function buyCard(): boolean { if (purse.ic !== null || !pay(CARD_PRICE)) return false; setPurse({ ic: CARD_PRICE - CARD_DEPOSIT }); return true; }
export function charge(yen: number): boolean { if (purse.ic === null || purse.ic + yen > CARD_MAX || !pay(yen)) return false; setPurse({ ic: purse.ic + yen }); return true; }
export function buyTicket(from: string, yen: number): boolean { if (!pay(yen)) return false; setPurse({ ticket: { from, yen } }); return true; }

export type Gate = { ok: true; paid?: number; left?: number } | { ok: false; why: 'empty' | 'noticket' | 'short' | 'ticketshort' | 'wrongstation' };
/** In through the gate. In Osaka a card with any money on it lets you in, even when it won't get you out. */
export function enter(st: string, by: 'ic' | 'ticket'): Gate {
  if (by === 'ic') { if (purse.ic === null) return { ok: false, why: 'noticket' }; if (purse.ic <= 0) return { ok: false, why: 'empty' }; setPurse({ inside: { by, from: st } }); return { ok: true, left: purse.ic }; }
  if (!purse.ticket) return { ok: false, why: 'noticket' }; if (purse.ticket.from !== st) return { ok: false, why: 'wrongstation' };
  setPurse({ inside: { by, from: st } }); return { ok: true };
}
/** Out through the gate, with whatever you went in with. */
export function leave(st: string): Gate {
  const i = purse.inside; if (!i) return { ok: true };
  if (i.from === st) { setPurse({ inside: null }); return { ok: true, left: i.by === 'ic' ? purse.ic! : undefined }; }      // changed your mind: back out for nothing, and a ticket is still good
  const f = fare(i.from, st);
  if (i.by === 'ic') { if ((purse.ic ?? 0) < f) return { ok: false, why: 'short' }; setPurse({ ic: purse.ic! - f, inside: null }); return { ok: true, paid: f, left: purse.ic! }; }
  if ((purse.ticket?.yen ?? 0) < f) return { ok: false, why: 'ticketshort' };
  setPurse({ ticket: null, inside: null }); return { ok: true };
}
/** What the yellow machine asks for: how much is missing to get out here. */
export function shortfall(st: string): number { const i = purse.inside; if (!i || i.from === st) return 0; return Math.max(0, fare(i.from, st) - (i.by === 'ic' ? purse.ic ?? 0 : purse.ticket?.yen ?? 0)); }
export function settle(st: string): boolean { const n = shortfall(st); if (!n || purse.inside?.by !== 'ticket' || !pay(n)) return false; setPurse({ ticket: { ...purse.ticket!, yen: purse.ticket!.yen + n } }); return true; }
/** The staff let you back out where you came in: the card's entry is cancelled, or the ticket is given back. */
export function cancelEntry(st: string): boolean { if (purse.inside?.from !== st) return false; setPurse({ inside: null }); return true; }
export const cameFrom = () => purse.inside ? station(purse.inside.from) : null;

/** The Shinkansen gates: they want the right tickets, give them back on the way in and keep them on the way out. */
export function enterShin(st: string): Gate { const t = purse.shin; if (!t) return { ok: false, why: 'noticket' }; if (t.from !== st && !(t.used && t.to === st)) return { ok: false, why: 'wrongstation' }; setPurse({ shin: { ...t, used: true } }); return { ok: true }; }
export function leaveShin(st: string): Gate { const t = purse.shin; if (!t) return { ok: true }; setPurse({ shin: t.from === st ? { ...t, used: false } : null }); return { ok: true }; }
