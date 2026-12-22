import { UI } from './ui';
let inst: UI | null = null;
/** One shared HTML layer for all scenes. */
export const getUI = () => (inst ??= new UI(() => window.dispatchEvent(new Event('yomichi:settings'))));
