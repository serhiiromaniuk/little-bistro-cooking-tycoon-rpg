import type { Locator } from '@playwright/test';

const INSET = 20;

/** What a player cannot touch, read or hear inside `root`. */
export function faults(root: Locator): Promise<string[]> {
  return root.evaluate((root, inset) => {
    const found = new Set<string>();
    const cyrillic = /[А-ЩЬЮЯЄІЇҐа-щьюяєіїґ]/;
    const describe = (el: Element) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} «${(el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 40)}»`;
    const shown = (el: Element) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const outside = (r: DOMRect, slack: number) => r.left < inset - slack || r.top < inset - slack || r.right > innerWidth - inset + slack || r.bottom > innerHeight - inset + slack;

    type Colour = [number, number, number, number];
    const colours = (text: string): Colour[] => [...text.matchAll(/rgba?\(([^)]+)\)/g)].map(match => {
      const [r, g, b, a = 1] = match[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
      return [r!, g!, b!, a];
    });
    const over = (top: Colour, below: Colour): Colour => [0, 1, 2].map(i => top[i]! * top[3] + below[i]! * (1 - top[3])).concat(1) as Colour;
    const light = (c: Colour) => {
      const [r, g, b] = c.map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: Colour, b: Colour) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
    /** Every colour that can lie behind what `el` draws. Over the room it may be black or white. */
    function behind(el: Element | null): Colour[] {
      if (!el || el.classList.contains('game-screen')) return [[0, 0, 0, 1], [255, 255, 255, 1]];
      const style = getComputedStyle(el);
      const stops = style.backgroundImage.includes('gradient') ? colours(style.backgroundImage) : [];
      const own = stops.length ? stops : colours(style.backgroundColor).filter(c => c[3] > 0);
      if (own.length && own.every(c => c[3] === 1)) return own;
      const under = behind(el.parentElement);
      return own.length ? own.flatMap(top => under.map(below => over(top, below))) : under;
    }

    const controls = [...root.querySelectorAll<HTMLElement>('button, summary, select, input, [tabindex="0"]')]
      .filter(el => shown(el) && !el.closest('.dev-panel'));
    for (const control of controls) {
      control.scrollIntoView({ block: 'center', inline: 'nearest' });
      const target = control instanceof HTMLInputElement && control.labels?.[0] ? control.labels[0] : control;
      const box = target.getBoundingClientRect();
      if (box.width < 43.9 || box.height < 43.9) found.add(`smaller than 44×44 (${Math.round(box.width)}×${Math.round(box.height)}): ${describe(control)}`);
      // A list scrolls what is taller than itself: only the part it shows can be past the edge.
      let top = box.top, bottom = box.bottom;
      for (let el = target.parentElement; el && el !== root; el = el.parentElement) {
        if (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
        const port = el.getBoundingClientRect();
        top = Math.max(top, port.top);
        bottom = Math.min(bottom, port.bottom);
      }
      if (outside(new DOMRect(box.left, top, box.width, bottom - top), 1)) found.add(`past the safe edge: ${describe(control)}`);
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (!target.contains(hit)) found.add(`covered by ${hit && describe(hit)}: ${describe(control)}`);
      const spoken = control.getAttribute('aria-label') ?? (control instanceof HTMLSelectElement || control instanceof HTMLInputElement ? control.labels?.[0]?.textContent : null) ?? [...control.childNodes]
        .filter(node => !(node instanceof Element && node.getAttribute('aria-hidden') === 'true'))
        .map(node => node.textContent).join('');
      if (!cyrillic.test(spoken)) found.add(`no spoken name: ${describe(control)}`);
      if (!(control as HTMLButtonElement).disabled && control.closest('.ui-panel')) {
        const style = getComputedStyle(control);
        const around = behind(control.parentElement);
        const edge = colours(style.borderTopColor)[0]!, fill = colours(style.backgroundColor)[0]!;
        const seen = around.every(paper => ratio(over(edge, paper), paper) >= 3 || ratio(over(fill, paper), paper) >= 3);
        if (!seen) found.add(`edge under 3:1: ${describe(control)}`);
      }
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!, words = node.textContent!.trim();
      if (!words || !shown(parent) || parent.closest('.dev-panel, select, progress, textarea[data-machine-readable]')) continue;
      if (/[A-Za-z]/.test(words)) found.add(`not Ukrainian: «${words}»`);
      parent.scrollIntoView({ block: 'center', inline: 'nearest' });
      const range = document.createRange();
      range.selectNodeContents(node);
      for (let line = 0; line < range.getClientRects().length; line++) {
        let rect = range.getClientRects()[line]!;
        for (let el: Element | null = parent; el && !el.classList.contains('game-screen'); el = el.parentElement) {
          if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
            const box = el.getBoundingClientRect();
            if (rect.top < box.top || rect.bottom > box.bottom) { el.scrollTop += rect.top - box.top - 4; rect = range.getClientRects()[line]!; }
          }
        }
        if (!rect.width) continue;
        if (outside(rect, 2)) found.add(`words past the safe edge: «${words}»`);
        // A font's own box is a little taller than its line, so height has more slack than width.
        const holds = (el: Element) => {
          const box = el.getBoundingClientRect();
          return rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 3 && rect.bottom <= box.bottom + 3;
        };
        for (let el: Element | null = parent; el && !el.classList.contains('game-screen'); el = el.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(el);
          if ((overflowX !== 'visible' || overflowY !== 'visible') && !holds(el)) found.add(`clipped by ${describe(el)}: «${words}»`);
        }
        const frame = parent.closest('button, summary, .ui-card, .ui-toast');
        if (frame && !holds(frame)) found.add(`spills out of ${describe(frame)}: «${words}»`);
      }
      if (parent.closest('button')) for (const word of node.textContent!.matchAll(/\p{L}+/gu)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        if (range.getClientRects().length > 1) found.add(`a word broken in two: «${word[0]}» in ${describe(parent)}`);
      }
      // A button that cannot be pressed is exempt (WCAG 1.4.3).
      if (parent.closest('button:disabled')) continue;
      const ink = colours(getComputedStyle(parent).color)[0]!;
      // Faded paper and ink let what lies behind through.
      for (let el: Element | null = parent; el; el = el.parentElement) ink[3] *= Number(getComputedStyle(el).opacity);
      const worst = Math.min(...behind(parent).map(paper => ratio(over(ink, paper), paper)));
      if (worst < 4.5) found.add(`contrast ${worst.toFixed(2)}: «${words}» in ${describe(parent)}`);
    }

    // What a field shows is not a text node: its value, or the grey words asking for one.
    for (const field of root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('select, input:not([type=checkbox], [type=radio], [type=range])')) {
      if (!shown(field) || field.disabled || field.closest('.dev-panel')) continue;
      const hint = field instanceof HTMLInputElement && !field.value && !!field.placeholder;
      const ink = colours(getComputedStyle(field, hint ? '::placeholder' : undefined).color)[0]!;
      const worst = Math.min(...behind(field).map(paper => ratio(over(ink, paper), paper)));
      if (worst < 4.5) found.add(`contrast ${worst.toFixed(2)}: field ${describe(field)}`);
    }
    for (const picture of root.querySelectorAll('img, svg, [role=img]')) {
      if (!shown(picture) || picture.closest('[aria-hidden=true], .dev-panel, button, summary')) continue;
      const name = picture.getAttribute('aria-label') ?? picture.getAttribute('alt');
      if (name === null || (picture.getAttribute('role') === 'img' && !cyrillic.test(name))) found.add(`picture without a name: ${describe(picture)}`);
    }

    for (const meter of root.querySelectorAll('.ui-meter, .task-progress')) {
      if (!shown(meter)) continue;
      const track = colours(getComputedStyle(meter).backgroundColor)[0]!;
      const fill = colours(getComputedStyle(meter.firstElementChild!).backgroundColor)[0]!;
      if (ratio(track, fill) < 3) found.add(`meter under 3:1 (${ratio(track, fill).toFixed(2)}) in ${describe(meter.closest('li, section')!)}`);
    }
    for (const named of [root, ...root.querySelectorAll('[aria-label]')]) {
      const label = named.getAttribute('aria-label');
      if (label && /[A-Za-z]/.test(label) && !named.closest('.dev-panel')) found.add(`not Ukrainian: «${label}»`);
    }
    return [...found];
  }, INSET);
}

