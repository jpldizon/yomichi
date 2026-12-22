// Text input for typed answers and conversation. The custom kana flick keyboard is Confirmed but its
// UX isn't designed yet, so everything goes through this interface; the temporary provider below uses
// the phone's own keyboard and will be swapped for the flick keyboard without touching callers.

export interface TextRequest {
  placeholder?: string;
  kanaOnly?: boolean;           // expect kana (the flick keyboard will enforce it; the native one can't)
  prompt?: string;              // shown above the field (HTML allowed: furigana)
  maxLength?: number;
}
export interface TextInputProvider { open(req: TextRequest): Promise<string | null> }  // null = cancelled

/** TEMPORARY: native keyboard in an overlay. Replace with the flick keyboard when it is designed. */
export class NativeTextInput implements TextInputProvider {
  open(req: TextRequest): Promise<string | null> {
    return new Promise(resolve => {
      const box = document.createElement('div');
      box.className = 'textin';
      box.innerHTML = `${req.prompt ? `<div class="tprompt" lang="ja">${req.prompt}</div>` : ''}
        <form><input lang="ja" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"
          maxlength="${req.maxLength ?? 60}" placeholder="${req.placeholder ?? ''}"><button>OK</button></form>
        <button class="tcancel" type="button">Cancel</button>`;
      document.body.appendChild(box);
      const input = box.querySelector('input')!;
      const done = (v: string | null) => { box.remove(); resolve(v); };
      box.querySelector('form')!.addEventListener('submit', e => { e.preventDefault(); done(input.value.trim() || null); });
      box.querySelector('.tcancel')!.addEventListener('click', () => done(null));
      setTimeout(() => input.focus(), 50);
    });
  }
}

let provider: TextInputProvider = new NativeTextInput();
export const textInput = () => provider;
export const setTextInput = (p: TextInputProvider) => { provider = p; };
