// The compass card (how this town is going) and the travel map at the station.
import { JOURNEY, townInfo, townNow } from '../learn/ofuda';
import { NEXT_AT, type TownState } from '../learn/town';
import { settings } from '../core/settings';

const ring = (T: TownState, label: string) => `<div class="tn-ring ${T.phase === 'cleared' && !T.calling ? 'gold' : ''}" style="--ring:${Math.round(T.ring * 360)}deg"><b>${label}</b></div>`;
function status(T: TownState): string {
  if (settings.playtest) return 'Playtest mode is on, so nothing you answer is saved and towns make no progress. Turn it off in the gear menu when you want to play for real.';
  if (T.phase === 'learning') return T.made < T.total ? `${T.total - T.made} ofuda are still waiting at the shrine. An ofuda is mastered once you get it right again on a later day.` : 'You have every ofuda here. Each one is mastered once you get it right again on a later day.';
  if (T.phase === 'boss') return 'Everything here is mastered. The town’s great spirit has come out: follow the compass to it.';
  if (T.calling) return `The gold is fading: ${T.fading.length} ofuda are slipping from memory, and spirits are stirring again. Win them back in a fight or at the shrine.`;
  if (T.fading.length) return `${T.fading.length} ofuda ${T.fading.length > 1 ? 'are' : 'is'} starting to fade. A fight or some practice will bring back the shine.`;
  return T.perfect ? 'Perfected. You have remembered everything here for weeks. Come back now and then to keep it that way.' : 'Cleared. Keep what you learned here for three weeks and the town is perfected.';
}
function overlay(html: string) { const el = document.createElement('div'); el.className = 'sense-ask'; el.dataset.menu = '1'; el.innerHTML = html; document.body.appendChild(el); return el; }
const pressed = (el: HTMLElement) => new Promise<string>(r => el.querySelectorAll<HTMLElement>('[data-a]').forEach(b => b.addEventListener('click', () => { el.remove(); r(b.dataset.a!); })));

/** Tapping the compass. `out`: a spirit is already hiding (or the street is still settling after a fight). */
export function compassCard(town: string, T: TownState, out: boolean): Promise<string> {
  const need = Math.ceil(T.total * NEXT_AT);
  return pressed(overlay(`<div class="mg-panel tn-card"><h3>${townInfo(town).name}</h3>${ring(T, T.phase === 'cleared' ? `${T.total - T.fading.length}/${T.total}` : `${T.held}/${T.total}`)}
    <p>${status(T)}</p>${T.nextOpen || settings.playtest ? '' : `<p class="tn-dim">The line to the next town opens at ${need} mastered. You don’t have to finish here first.</p>`}
    <div>${out ? '' : '<button class="mg-panel go" data-a="hunt">Look for a spirit</button>'}<button class="mg-panel" data-a="map">Map</button><button class="mg-panel" data-a="close">Close</button></div></div>`));
}
/** The map at the station: every town on the line and how it stands. */
export async function travelMap(here: string): Promise<string> {
  const towns = JOURNEY.flatMap(j => j.towns.map(t => ({ ...t, pref: j.pref, T: townNow(t.id) }))), last = towns[towns.length - 1], need = Math.ceil(last.T.total * NEXT_AT);
  return pressed(overlay(`<div class="mg-panel tn-card tn-map"><h3>Where to?</h3><div class="tn-line">${towns.map(t => `<button class="tn-stop ${t.id === here ? 'here' : ''}" data-a="${t.id === here ? 'close' : `go:${t.id}`}">${ring(t.T, t.T.phase === 'cleared' ? (t.T.perfect ? '極' : '済') : `${Math.round(t.T.ring * 100)}%`)}<span>${townInfo(t.id).name}<small>${t.id === here ? 'You are here' : t.pref}</small></span></button>`).join('<i></i>')}
      <i></i><div class="tn-stop soon"><div class="tn-ring"><b>?</b></div><span>Next town<small>${last.T.nextOpen ? 'The line is open. Coming soon' : `Opens at ${need} mastered (${last.T.held} now)`}</small></span></div></div>
    <div><button class="mg-panel" data-a="close">Back to the street</button></div></div>`));
}
