import { beforeEach, describe, expect, it } from 'vitest';
import { KUKO, MIDOSUJI, SANYO, transferAt, TOWN_STATION, dirTo, fare, faresFrom, nextStop, routes, station } from '../src/world/rail';
import { buyCard, buyTicket, cancelEntry, charge, enter, leave, purseNow, resetPurse, setPurse, settle, shortfall, enterShin, leaveShin } from '../src/world/purse';

describe('the Midosuji Line', () => {
  it('runs in order with real numbers', () => {
    MIDOSUJI.stops.forEach((q, i) => { expect(q.no).toBe(`M${13 + i}`); if (i) { expect(q.km).toBeGreaterThan(MIDOSUJI.stops[i - 1].km); expect(q.min).toBeGreaterThan(0); } });
  });
  it('charges the real fares', () => {
    expect(fare('nb', 'dz')).toBe(190); expect(fare('so', 'tn')).toBe(290); expect(fare('nb', 'um')).toBe(240); expect(fare('dz', 'nb')).toBe(fare('nb', 'dz')); expect(faresFrom('nb')).toEqual([190, 240, 290, 340]);
  });
  it('knows which way to go, and where a train ends', () => {
    expect(dirTo(MIDOSUJI, 'nb', 'dz')).toBe(0); expect(nextStop(MIDOSUJI, 'nb', 0)!.id).toBe('dk'); expect(nextStop(MIDOSUJI, 'nb', 1)!.id).toBe('ss'); expect(nextStop(MIDOSUJI, 'nm', 0)).toBeNull(); expect(nextStop(MIDOSUJI, 'so', 1)).toBeNull();
  });
  it('finds the way between the two towns', () => {
    const [r] = routes('dotonbori', 'shinsekai'); expect(r.stops.map(q => q.ja)).toEqual(['なんば', '大国町', '動物園前']); expect(r.ride).toBe(4); expect(routes('shinsekai', 'dotonbori')[0].dir).toBe(1);
    for (const t of Object.values(TOWN_STATION)) expect(station(t.st)).toBeTruthy();
  });
});
describe('getting through the gates', () => {
  beforeEach(resetPurse);
  it('needs a card or a ticket', () => { expect(enter('nb', 'ic')).toEqual({ ok: false, why: 'noticket' }); expect(enter('nb', 'ticket')).toEqual({ ok: false, why: 'noticket' }); });
  it('takes the fare from the card on the way out', () => { buyCard(); expect(purseNow().ic).toBe(1500); expect(enter('nb', 'ic').ok).toBe(true); expect(purseNow().ic).toBe(1500); expect(leave('dz')).toEqual({ ok: true, paid: 190, left: 1310 }); });
  it('lets a nearly empty card in but not out, until it is charged', () => {
    setPurse({ ic: 50 }); expect(enter('nb', 'ic').ok).toBe(true); expect(leave('dz')).toEqual({ ok: false, why: 'short' }); expect(purseNow().inside).toBeTruthy(); expect(shortfall('dz')).toBe(140); charge(1000); expect(leave('dz')).toEqual({ ok: true, paid: 190, left: 860 });
    setPurse({ ic: 0 }); expect(enter('nb', 'ic')).toEqual({ ok: false, why: 'empty' });
  });
  it('asks for the difference on a cheap ticket', () => { buyTicket('nb', 190); enter('nb', 'ticket'); expect(leave('um')).toEqual({ ok: false, why: 'ticketshort' }); expect(settle('um')).toBe(true); expect(leave('um').ok).toBe(true); expect(purseNow().ticket).toBeNull(); });
it('lets you back out where you came in, for nothing', () => { buyCard(); enter('nb', 'ic'); expect(leave('nb')).toEqual({ ok: true, left: 1500 }); expect(purseNow()).toMatchObject({ ic: 1500, inside: null }); buyTicket('nb', 190); enter('nb', 'ticket'); expect(leave('nb').ok).toBe(true); expect(purseNow().ticket).toEqual({ from: 'nb', yen: 190 }); enter('nb', 'ic'); expect(cancelEntry('dz')).toBe(false); expect(cancelEntry('nb')).toBe(true); });
  it('stops you when cash runs out, once cash counts', () => { setPurse({ cash: 100 }); expect(buyTicket('nb', 190)).toBe(false); expect(buyCard()).toBe(false); expect(purseNow().cash).toBe(100); });
});

describe('to Fukuoka and back', () => {
  beforeEach(resetPurse);
  it('keeps both new lines in order', () => { for (const l of [SANYO, KUKO]) l.stops.forEach((q, i) => { if (i) { expect(q.km).toBeGreaterThan(l.stops[i - 1].km); expect(q.min).toBeGreaterThan(0); } }); expect(SANYO.stops.reduce((n, q) => n + q.min, 0)).toBe(148); expect(new Set([MIDOSUJI, SANYO, KUKO].flatMap(l => l.stops.map(q => q.id))).size).toBe(MIDOSUJI.stops.length + SANYO.stops.length + KUKO.stops.length); });
  it('charges Fukuoka’s own subway fares', () => { expect(fare('k11', 'k9')).toBe(210); expect(fare('k11', 'k13')).toBe(260); expect(fare('k1', 'k13')).toBe(340); expect(fare('xo', 'xf')).toBe(16020); });
  it('changes at Shin-Osaka and Hakata, both ways', () => {
    expect(transferAt('so')).toBe('xo'); expect(transferAt('xf')).toBe('k11'); expect(transferAt('nb')).toBeUndefined();
    const [a] = routes('dotonbori', 'nakasu'), [b] = routes('nakasu', 'shinsekai'); expect(a.legs!.map(l => [l.from, l.to, l.dir])).toEqual([['nb', 'so', 1], ['xo', 'xf', 0], ['k11', 'k9', 1]]); expect(b.legs!.map(l => [l.from, l.to, l.dir])).toEqual([['k9', 'k11', 0], ['xf', 'xo', 1], ['so', 'dz', 0]]);
    expect(a.fare).toBe(fare('nb', 'so') + 16020 + 210);
  });
  it('wants a ticket at the Shinkansen gates, and keeps it when you get out', () => {
    expect(enterShin('xo').ok).toBe(false); const t = { from: 'xo', to: 'xf', no: 1, dep: '', arr: '', car: 15, row: 7, seat: 'E' as const }; setPurse({ shin: t }); expect(enterShin('xf').ok).toBe(false); expect(enterShin('xo').ok).toBe(true); expect(leaveShin('xo').ok).toBe(true); expect(purseNow().shin).toBeTruthy();
    enterShin('xo'); expect(leaveShin('xf').ok).toBe(true); expect(purseNow().shin).toBeNull();
  });
});
import { ROOMS as RR, OUT as GO, IN as GI } from '../src/world/railRooms';
import { inside as within } from '../src/world/paintedRooms';
describe('the gates', () => { it('always leave you on open floor with room to walk', () => { const H = RR.hall, ok = (x: number, y: number) => within(H.floor, x, y) && !H.blocks.some(b => within(b, x, y)); for (const [x, y] of [...GO, ...GI]) for (const [a, b] of [[0, 0], [14, 0], [-14, 0], [0, 9], [0, -9]]) expect(ok(x + a, y + b), `${x},${y}`).toBe(true); }); });
