import { describe, it, expect } from 'vitest';
import { generateRoom, shopType } from '../src/world/interiors';

const shops = [
  { n: 'セブン-イレブン', x: 103, y: 742, shop: 'convenience', brand: '7-ELEVEN' },
  { n: '一風堂', x: 341, y: 226, amenity: 'restaurant', cuisine: 'ramen' },
  { n: 'やよい軒', x: 300, y: 500, amenity: 'restaurant' },
  { n: 'ふじひこ', x: 398, y: 862, amenity: 'pub' },
];

describe('shop interiors', () => {
  it('pick the right rulebook', () => {
    expect(shops.map(shopType)).toEqual(['konbini', 'noodle', 'teishoku', 'izakaya']);
    expect(shopType({ n: '洋服の店', x: 0, y: 0, shop: 'clothes' })).toBe('boutique');
    expect(shopType({ n: '抹茶カフェ 静', x: 0, y: 0, amenity: 'cafe' })).toBe('sweets');
    expect(shopType({ n: '本屋', x: 0, y: 0, shop: 'books' })).toBeNull();
  });
  it('the same shop always makes the same room; another shop makes a different one', () => {
    for (const s of shops) expect(JSON.stringify(generateRoom(s, 10))).toBe(JSON.stringify(generateRoom(s, 10)));
    const a = generateRoom(shops[0], 10), b = generateRoom({ ...shops[0], x: 500 }, 10);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });
  it('every room has what its rulebook requires', () => {
    const has = (k: string, s: typeof shops[number]) => generateRoom(s, 10).pieces.some(p => p.kind === k);
    expect(has('counter', shops[0]) && has('fridge', shops[0]) && has('shelf', shops[0])).toBe(true);
    expect(has('ticket', shops[1]) && has('counter', shops[1]) && has('stool', shops[1])).toBe(true);
    expect(has('ticket', shops[2]) && has('table', shops[2])).toBe(true);
    expect(has('counter', shops[3]) && has('lantern', shops[3])).toBe(true);
    for (const s of shops) { const r = generateRoom(s, 10); expect(r.staff.length).toBeGreaterThan(0); expect(r.door.y).toBe(r.d); }
  });
});
