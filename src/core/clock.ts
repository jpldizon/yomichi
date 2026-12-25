// The real time of day, shared by everything that follows it. Tests can set window.yomichiHour.
export function hourNow(): number { const t = (window as unknown as { yomichiHour?: number }).yomichiHour; if (t !== undefined) return t; const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
