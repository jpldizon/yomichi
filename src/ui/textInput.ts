// Text input for typed answers and conversation. Everything goes through this interface: kana answers
// (kanaOnly) open the custom flick keyboard (src/ui/flickKeyboard.ts), free text uses the phone's keyboard.

export interface TextRequest {
  placeholder?: string;
  kanaOnly?: boolean;           // expect kana (the flick keyboard will enforce it; the native one can't)
  prompt?: string;              // shown above the field (HTML allowed: furigana)
  maxLength?: number;
}
export interface TextInputProvider { open(req: TextRequest): Promise<string | null> }  // null = cancelled

/** The phone's own keyboard in an overlay (free text; kana answers go to the flick keyboard). */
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
