export type Child = Node | string | null | false | undefined;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k === 'class') e.className = String(v); else if (k === 'style') e.style.cssText = String(v); else e.setAttribute(k, v === true ? '' : String(v)); }
  e.append(...kids.filter((x): x is Node | string => x !== null && x !== undefined && x !== false)); return e;
}
export const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
