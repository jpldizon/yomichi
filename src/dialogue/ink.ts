// Ink adapter (narrative scripting). The inkjs runtime loads from the CDN on first use and is cached by
// the service worker for offline play. Stories read and write NPC memory through external functions, and
// a choice tagged `# respond:<setId>` means the player answers by typing or speaking, not by tapping.
// Conversation content and UX are not designed yet; this is the plumbing only.

import type { World } from './world';

const INK = 'https://cdn.jsdelivr.net/npm/inkjs@2.3.2/dist/ink-full.js';
interface InkChoice { text: string; index: number; tags: string[] | null }
interface InkStory {
  canContinue: boolean; currentChoices: InkChoice[]; currentTags: string[] | null;
  Continue(): string; ChooseChoiceIndex(i: number): void;
  BindExternalFunction(name: string, fn: (...a: unknown[]) => unknown, lookaheadSafe?: boolean): void;
  variablesState: Record<string, unknown>; ChoosePathString(path: string): void;
}
type InkLib = { Story: new (json: string | object) => InkStory; Compiler: new (src: string) => { Compile(): InkStory } };

let lib: Promise<InkLib> | null = null;
export function loadInk(): Promise<InkLib> {
  return lib ??= new Promise((resolve, reject) => {
    const w = window as unknown as { inkjs?: InkLib };
    if (w.inkjs) return resolve(w.inkjs);
    const s = document.createElement('script'); s.src = INK;
    s.onload = () => w.inkjs ? resolve(w.inkjs) : reject(new Error('inkjs missing'));
    s.onerror = () => { lib = null; reject(new Error('Ink runtime unavailable offline until first download')); };
    document.head.appendChild(s);
  });
}

export interface Beat { lines: { text: string; tags: string[] }[]; choices: { text: string; index: number; respond?: string }[] }

export class Conversation {
  private constructor(private story: InkStory) {}

  /** Compiled JSON (from inklecate) or ink source (compiled on the phone; fine for small scenes). */
  static async open(source: string | object, npcId: string, world: World): Promise<Conversation> {
    const ink = await loadInk();
    const story = typeof source === 'string' && !source.trimStart().startsWith('{') ? new ink.Compiler(source).Compile() : new ink.Story(source);
    const c = new Conversation(story);
    // NPC memory, available to every story
    story.BindExternalFunction('first_meeting', () => world.npc(npcId).visits <= 1, true);
    story.BindExternalFunction('visits', () => world.npc(npcId).visits, true);
    story.BindExternalFunction('days_since', () => Math.floor(world.daysSince(npcId)), true);
    story.BindExternalFunction('knows_name', () => world.npc(npcId).knowsName, true);
    story.BindExternalFunction('address', () => world.address(npcId), true);
    story.BindExternalFunction('player_name', () => world.state.player.name ?? '', true);
    story.BindExternalFunction('learn_name', () => { world.learnName(npcId); }, false);
    story.BindExternalFunction('rel', () => world.npc(npcId).rel, true);
    story.BindExternalFunction('add_rel', (d: unknown) => world.rel(npcId, Number(d)), false);
    story.BindExternalFunction('get', (k: unknown) => world.flag(npcId, String(k)) ?? 0, true);
    story.BindExternalFunction('set', (k: unknown, v: unknown) => { world.flag(npcId, String(k), v as string | number | boolean); }, false);
    story.BindExternalFunction('count', (k: unknown) => world.count(npcId, String(k)), false);
    return c;
  }

  next(): Beat {
    const lines: Beat['lines'] = [];
    while (this.story.canContinue) {
      const text = this.story.Continue().trim();
      if (text) lines.push({ text, tags: this.story.currentTags ?? [] });
    }
    const choices = this.story.currentChoices.map(ch => {
      const r = (ch.tags ?? []).find(t => t.startsWith('respond:'));
      return { text: ch.text, index: ch.index, respond: r?.slice(8).trim() };
    });
    return { lines, choices };
  }
  choose(index: number) { this.story.ChooseChoiceIndex(index); }
  jump(path: string) { this.story.ChoosePathString(path); }
  get vars() { return this.story.variablesState; }
}
