// How a book looks: the palette's display commands stop where they should and the book follows them, the book's own
// alignment and sizes give way where the reader asks, text stays readable on the book's own colors in each theme,
// Focus mode comes and goes, and the keys that turn pages do, unless they are told not to.

import {
  blankBelowText,
  boxesInColumn,
  closeBooks,
  closeDisplayBar,
  closeEveryTab,
  computedText,
  type DrawerShown,
  drawerRoom,
  drawerSliders,
  dropCaps,
  emptyPageAtSectionEnd,
  fakeMobileNavbar,
  firstLineIndents,
  firstSlider,
  flipDrawerSwitch,
  focusScreenChanges,
  focusState,
  getDisplay,
  goToSectionWith,
  layoutsPerChange,
  narrowDisplayBar,
  nativeButtonsOver,
  noticeCount,
  noticesSince,
  openBook,
  openDisplayTab,
  pageGapAt,
  paginatorHas,
  pastColumn,
  pressInBook,
  pressInDrawer,
  readingPos,
  runCommand,
  setDeviceValue,
  setDisplay,
  setHistoryEnabled,
  settledPlace,
  showBook,
  spacingInside,
  spacingOf,
  styleOf,
  swipeIgnored,
  textHeight,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect, type TestContext } from '../runner';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The page dressed as a phone of one system with Obsidian's bar floating, or left as a computer for null: how far the
 * debug button and a recording's status end above that bar, and where the debug log is while open and once closed.
 */
async function debugLogOnPhone(system: string | null): Promise<{
  gap: number;
  recordingGap: number;
  inBody: boolean;
  marked: boolean;
  closeOnTop: boolean;
  backInView: boolean;
}> {
  const { body } = document;
  const view = document.querySelector<HTMLElement>('.orbis-container');
  const chip = view?.querySelector<HTMLElement>('.orbis-debug-chip');
  const panel = view?.querySelector<HTMLElement>('.orbis-debug-overlay');
  if (!view || !chip || !panel) throw new Error('no debug button or log in the open book');
  const wanted = system ? ['is-mobile', 'is-phone', 'is-floating-nav', 'has-native-chrome', system] : [];
  const phone = wanted.filter((c) => !body.classList.contains(c));
  body.classList.add(...phone);
  // A phone shows only the pane marked visible, which a computer marks none of.
  const panes: Element[] = [];
  for (let el: Element | null = view; el && system; el = el.parentElement) {
    if (el.matches('.workspace-split, .workspace-tabs') && !el.matches('.mod-visible')) panes.push(el);
  }
  for (const el of panes) el.classList.add('mod-visible');
  // Laid out by Obsidian's own styles, where a phone's native buttons are drawn.
  const bar = document.createElement('div');
  bar.className = 'mobile-navbar';
  if (system) body.append(bar);
  const recording = document.createElement('div');
  recording.className = 'orbis-recording-chip';
  recording.textContent = 'Recording…';
  view.append(recording);
  await new Promise((r) => setTimeout(r, 400));
  const above = (el: HTMLElement) => Math.round(bar.getBoundingClientRect().top - el.getBoundingClientRect().bottom);
  const seen = { gap: above(chip), recordingGap: above(recording) };
  chip.click();
  const close = panel.querySelector<HTMLElement>('.orbis-debug-overlay-header button:last-child');
  const box = close?.getBoundingClientRect();
  const top = box && document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  const open = {
    inBody: panel.parentElement === body,
    marked: panel.dataset.coversNativeChrome === 'true',
    closeOnTop: !!close && top === close,
  };
  close?.click();
  const backInView = panel.parentElement === view && panel.getClientRects().length === 0;
  recording.remove();
  bar.remove();
  for (const el of panes) el.classList.remove('mod-visible');
  body.classList.remove(...phone);
  return { ...seen, ...open, backInView };
}

/** Runs a display command `times` times, and returns each value it stored for `key`, in turn. */
async function step({ page }: TestContext, command: string, key: string, times: number): Promise<string[]> {
  const seen: string[] = [];
  for (let i = 0; i < times; i++) {
    await page.run(runCommand, `orbis-reader:${command}`);
    seen.push((await page.run(getDisplay, key)) ?? '');
  }
  return seen;
}

/** The average font size of the shown section's paragraphs, once the book has laid itself out again. */
async function paragraphSize({ page }: TestContext): Promise<number> {
  await sleep(800);
  const sizes = (await page.run(computedText, 'p', 40)).map((p) => p.size);
  return sizes.reduce((a, b) => a + b, 0) / Math.max(1, sizes.length);
}

async function open({ page }: TestContext, path: string): Promise<void> {
  await page.run(openBook, path, 30_000);
  await dismissDialogs(page);
}

export const displayTests: E2eTest[] = [
  {
    name: 'the display commands stop at their limits, and the book follows them',
    timeoutMs: 120_000,
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      await page.run(goToSectionWith, 'MENDING THE NETS', 40);

      const smaller = await step(context, 'orbis-decrease-font-size', 'orbis-font-size', 5);
      expect(smaller.at(-1) === '80', `Decrease font size stopped at ${smaller.at(-1)}%, not 80%`);
      const larger = await step(context, 'orbis-increase-font-size', 'orbis-font-size', 25);
      expect(larger.at(-1) === '300', `Increase font size stopped at ${larger.at(-1)}%, not 300%`);
      expect(larger[0] === '90', `Increase font size went from 80% to ${larger[0]}%, not 90%`);

      const spaced = await step(context, 'orbis-increase-line-spacing', 'orbis-line-height', 25);
      const closed = await step(context, 'orbis-decrease-line-spacing', 'orbis-line-height', 25);
      const odd = [...spaced, ...closed].find((v) => !/^\d(\.\d)?$/.test(v));
      expect(!odd, `a line spacing step stored ${odd}, a stray decimal`);
      expect(
        spaced.at(-1) === '3' && closed.at(-1) === '1',
        `line spacing stopped at ${spaced.at(-1)} and ${closed.at(-1)}, not 3 and 1`
      );

      const dimmer = await step(context, 'orbis-decrease-brightness', 'orbis-brightness', 12);
      expect(dimmer.at(-1) === '20', `Decrease brightness stopped at ${dimmer.at(-1)}%, not 20%`);
      const brighter = await step(context, 'orbis-increase-brightness', 'orbis-brightness', 12);
      expect(brighter.at(-1) === '100', `Increase brightness stopped at ${brighter.at(-1)}%, not 100%`);

      const wider = await step(context, 'orbis-increase-text-margins', 'orbis-margins', 15);
      expect(wider.at(-1) === '12', `Increase text margins stopped at ${wider.at(-1)}%, not 12%`);
      const narrower = await step(context, 'orbis-decrease-text-margins', 'orbis-margins', 15);
      expect(narrower.at(-1) === '0', `Decrease text margins stopped at ${narrower.at(-1)}%, not 0%`);

      // Cycle text alignment names each one as it goes.
      await page.run(setDisplay, 'orbis-text-align', 'book');
      const from = await page.run(noticeCount);
      const aligned = await step(context, 'orbis-cycle-text-alignment', 'orbis-text-align', 3);
      expect(aligned.join() === 'left,justify,book', `Cycle text alignment went ${aligned.join(', ')}`);
      const said = await page.run(noticesSince, from, 'Follow the book', 3000);
      expect(
        ['Text alignment: Left', 'Text alignment: Justified', 'Text alignment: Follow the book'].every((n) =>
          said.includes(n)
        ),
        `Cycle text alignment said ${JSON.stringify(said)}`
      );

      // The book's text, at 100% and at 150%: half as large again.
      await page.run(setDisplay, 'orbis-font-size', '100');
      const at100 = await paragraphSize(context);
      await page.run(setDisplay, 'orbis-font-size', '150');
      const at150 = await paragraphSize(context);
      expect(
        Math.abs(at150 / at100 - 1.5) < 0.05,
        `at 150% the text is ${(at150 / at100).toFixed(2)} times its size at 100%`
      );
    },
  },
  {
    name: 'drop caps and boxes with a width keep their place',
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/body-text-styles.epub');
      const spacing = (await page.run(getDisplay, 'orbis-line-height')) ?? '1.5';
      const family = (await page.run(getDisplay, 'orbis-font-family')) ?? 'default';
      try {
        for (const flow of ['scrolled', 'paginated']) {
          await page.run(setDisplay, 'orbis-flow', flow);
          await sleep(800);
          await page.run(goToSectionWith, 'Drop caps', 40);
          // Fonts differ in how tall their capitals are and where they sit in a line.
          for (const [lineHeight, font] of [
            ['1', 'default'],
            ['1.5', 'default'],
            ['1.5', 'Arial, sans-serif'],
            ['1.5', 'Verdana, sans-serif'],
            ['1.5', '"Times New Roman", serif'],
            ['2', 'default'],
            ['2.5', 'default'],
          ]) {
            await page.run(setDisplay, 'orbis-font-family', font);
            await page.run(setDisplay, 'orbis-line-height', lineHeight);
            await sleep(500);
            const caps = await page.run(dropCaps, 'span.letter');
            expect(
              caps.length === 2 && caps.every((c) => c.indented === 2),
              `at line spacing ${lineHeight} (${flow}), the drop caps indent ${caps.map((c) => c.indented).join(' and ')} lines`
            );
            // Level with the first line's capitals in any case. On the second line too, until the letter would be huge.
            expect(
              caps.every((c) => Math.abs(c.top) <= 1.2 && (Number(lineHeight) > 2 || Math.abs(c.foot) <= 1.2)),
              `at line spacing ${lineHeight} (${flow}, ${font}), the drop caps are off by ${JSON.stringify(caps)}`
            );
            const [own] = await page.run(dropCaps, 'span.own');
            expect(
              Math.abs(own.lineHeight - 0.9) < 0.01,
              `a letter with its own line height of 0.9 has ${own.lineHeight}`
            );
          }
          await page.run(goToSectionWith, 'Boxes with a width', 40);
          const [wide, narrow] = await page.run(boxesInColumn, 'div.plate');
          expect(wide.width <= wide.column, `a wide box is ${wide.width} px across in a ${wide.column} px column`);
          expect(
            narrow.width === 120 && narrow.left > 10 && Math.abs(narrow.left - narrow.right) < 1,
            `a narrow box has ${narrow.left} px on its left and ${narrow.right} px on its right (${flow})`
          );
          const roomy = [
            'width: 100%; margin: 0 5%',
            'width: 100%; padding: 0 20px',
            'width: 2000px; border: 9px solid',
          ];
          const past = await page.run(pastColumn, roomy);
          expect(
            past.every((px) => px <= 0),
            `boxes with margins, padding and a border go ${past.join(', ')} px past the column (${flow})`
          );
        }
      } finally {
        await page.run(setDisplay, 'orbis-line-height', spacing);
        await page.run(setDisplay, 'orbis-font-family', family);
      }
    },
  },
  {
    name: "the reader's alignment and size reach a book's own styles",
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/body-text-styles.epub');
      await page.run(goToSectionWith, 'Justified by the book', 40);
      await page.run(setDisplay, 'orbis-text-align', 'book');
      await sleep(800);
      const own = await page.run(computedText, 'p', 20);
      expect(
        own.some((p) => p.align === 'justify'),
        `the book's justified paragraphs are ${[...new Set(own.map((p) => p.align))].join(', ')}`
      );
      await page.run(setDisplay, 'orbis-text-align', 'left');
      await sleep(800);
      const left = await page.run(computedText, 'p', 20);
      expect(!left.some((p) => p.align === 'justify'), 'with Left chosen, a paragraph is still justified');

      await page.run(goToSectionWith, 'Centered and right-aligned lines', 40);
      await sleep(800);
      const lines = await page.run(computedText, 'p, div, h1, h2, h3', 60);
      expect(
        lines.some((l) => l.align === 'center'),
        'with Left chosen, the centered lines are no longer centered'
      );
      expect(
        lines.some((l) => l.align === 'right'),
        'with Left chosen, the right-aligned signature is no longer right'
      );

      // keyword-sizes.epub sets its sizes in every way CSS allows; each chapter's text grows with the font size.
      await page.run(setDisplay, 'orbis-text-align', 'book');
      await open(context, 'fixtures/keyword-sizes.epub');
      for (const chapter of [
        'Paragraphs set small',
        'Inline sizes',
        'Shorthand and important',
        'Relative sizes are left alone',
      ]) {
        await page.run(goToSectionWith, chapter, 40);
        await page.run(setDisplay, 'orbis-font-size', '100');
        const before = await paragraphSize(context);
        await page.run(setDisplay, 'orbis-font-size', '150');
        const after = await paragraphSize(context);
        expect(
          after / before > 1.3,
          `in "${chapter}", the text at 150% is ${(after / before).toFixed(2)} times its size at 100%`
        );
      }
    },
  },
  {
    name: 'character, word and paragraph spacing reach the paragraphs, and not the headings',
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      await page.run(goToSectionWith, 'Nobody in Marrowgate', 40);
      const keys = ['orbis-letter-spacing', 'orbis-word-spacing', 'orbis-paragraph-spacing'];
      for (const key of keys) await page.run(setDisplay, key, '0');
      await sleep(800);
      const own = await page.run(spacingOf, 'p', 10);
      const headings = await page.run(spacingOf, 'h1, h2, h3', 5);
      expect(own.length > 2, `the section shows ${own.length} paragraphs to measure`);

      // WCAG 1.4.12's figures: letters 12%, words 16%, paragraphs 200% of the font size.
      await page.run(setDisplay, 'orbis-letter-spacing', '12');
      await page.run(setDisplay, 'orbis-word-spacing', '16');
      await page.run(setDisplay, 'orbis-paragraph-spacing', '200');
      await sleep(800);
      const spaced = await page.run(spacingOf, 'p', 10);
      const near = (a: number, b: number) => Math.abs(a - b) < 0.6;
      for (const p of spaced) {
        expect(near(p.letter, 0.12 * p.size), `a paragraph's letters are ${p.letter}px apart at ${p.size}px, not 12%`);
        expect(near(p.word, 0.16 * p.size), `a paragraph's words are ${p.word}px apart at ${p.size}px, not 16%`);
        expect(near(p.above, 2 * p.size), `a paragraph has ${p.above}px above it at ${p.size}px, not 200%`);
      }
      for (const inside of await page.run(spacingInside)) {
        // Code keeps its letters and words; in Arabic only the words are spaced, since its letters join.
        const kept = inside.letter === 0 && (inside.tag !== 'code' || inside.word === 0);
        expect(kept, `inside a paragraph, ${JSON.stringify(inside)} is spaced`);
      }
      const spacedHeadings = await page.run(spacingOf, 'h1, h2, h3', 5);
      expect(
        JSON.stringify(spacedHeadings) === JSON.stringify(headings),
        `the headings changed: ${JSON.stringify(headings)} became ${JSON.stringify(spacedHeadings)}`
      );

      // Back to 0, the book's own again.
      for (const key of keys) await page.run(setDisplay, key, '0');
      await sleep(800);
      const back = await page.run(spacingOf, 'p', 10);
      expect(JSON.stringify(back) === JSON.stringify(own), `at 0, the paragraphs are ${JSON.stringify(back)}`);
    },
  },
  {
    name: 'paragraph indent sets the paragraphs that follow another, and leaves the rest to the book',
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/body-text-styles.epub');
      const flow = (await page.run(getDisplay, 'orbis-flow')) ?? 'paginated';
      const set = async (value: string) => {
        await page.run(setDisplay, 'orbis-paragraph-indent', value);
        await sleep(500);
      };
      /** What each kind of paragraph in the chapter is drawn with: see the fixture. */
      const drawn = async () => ({
        opens: await page.run(firstLineIndents, 'p.opens'),
        runs: await page.run(firstLineIndents, 'p.runs'),
        kept: await page.run(firstLineIndents, 'p.kept'),
      });
      const all = (values: number[], size: number) =>
        values.length > 0 && values.every((v) => Math.abs(v - size) < 0.06);
      const sizes = { none: 0, small: 1, medium: 1.5, large: 2 };
      try {
        for (const mode of ['scrolled', 'paginated']) {
          await page.run(setDisplay, 'orbis-flow', mode);
          await set('book');
          await page.run(goToSectionWith, 'Indented by the book', 40);
          const book = await drawn();
          expect(all(book.runs, 1.2), `the book's own indents are ${book.runs.join(', ')}, not 1.2 (${mode})`);
          for (const [value, size] of Object.entries(sizes)) {
            await set(value);
            const now = await drawn();
            const at = `at ${value} (${mode})`;
            expect(all(now.runs, size), `${at}, paragraphs that follow another are indented ${now.runs.join(', ')}`);
            expect(all(now.opens, 0), `${at}, paragraphs that start a run are indented ${now.opens.join(', ')}`);
            expect(
              JSON.stringify(now.kept) === JSON.stringify(book.kept),
              `${at}, verse, quotations and lists went from ${book.kept.join(', ')} to ${now.kept.join(', ')}`
            );
          }
          await set('book');
          expect(
            JSON.stringify(await drawn()) === JSON.stringify(book),
            `the book's indents did not come back (${mode})`
          );

          // A blank line between every two paragraphs isn't a scene break. Two of them are.
          await page.run(goToSectionWith, 'A blank line between paragraphs', 40);
          for (const [value, size] of [['large', 2] as const, ['none', 0] as const]) {
            await set(value);
            const { opens, runs } = await drawn();
            expect(
              all(opens, 0) && all(runs, size),
              `at ${value} (${mode}), with blank lines, the first in a scene are indented ${opens.join(', ')} and the others ${runs.join(', ')}`
            );
          }

          // Paragraphs that the book sets apart with space and no indent.
          await page.run(goToSectionWith, 'Justified by the book', 40);
          await set('medium');
          const [first, ...rest] = await page.run(firstLineIndents, 'p');
          expect(
            first === 0 && all(rest, 1.5),
            `spaced paragraphs are indented ${[first, ...rest].join(', ')} (${mode})`
          );
        }
      } finally {
        await set('book');
        await page.run(setDisplay, 'orbis-flow', flow);
      }
    },
  },
  {
    name: "bold text thickens all the book's text, and is gone when off",
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      await page.run(goToSectionWith, 'Nobody in Marrowgate', 40);
      const stroke = async (selector: string) =>
        (await page.run(styleOf, selector, '-webkit-text-stroke-width', 5)).map((w) => Number.parseFloat(w) || 0);
      await page.run(setDisplay, 'orbis-bold-text', 'off');
      await sleep(800);
      const off = await stroke('p');
      expect(off.length > 0 && off.every((w) => w === 0), `with Bold text off, paragraphs have outlines ${off}`);
      await page.run(setDisplay, 'orbis-bold-text', 'on');
      await sleep(800);
      for (const selector of ['p', 'h1, h2, h3']) {
        const on = await stroke(selector);
        expect(on.length > 0 && on.every((w) => w > 0), `with Bold text on, ${selector} have outlines ${on}`);
        // As wide for a heading's size as for a paragraph's.
        const sizes = (await page.run(styleOf, selector, 'font-size', 5)).map((s) => Number.parseFloat(s));
        expect(
          on.every((w, i) => Math.abs(w - 0.04 * sizes[i]) < 0.1),
          `with Bold text on, ${selector} of ${sizes} have outlines ${on}`
        );
      }
      await page.run(setDisplay, 'orbis-bold-text', 'off');
      await sleep(800);
      const again = await stroke('p');
      expect(
        again.every((w) => w === 0),
        `with Bold text off again, paragraphs have outlines ${again}`
      );
    },
  },
  {
    name: 'page turn slides in paged mode only, and the page still turns',
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      await page.run(goToSectionWith, 'Nobody in Marrowgate', 40);
      expect(!(await page.run(paginatorHas, 'animated')), 'with Page turn at its default, None, the page slides');
      await page.run(setDisplay, 'orbis-page-turn', 'slide');
      expect(await page.run(paginatorHas, 'animated'), 'with Page turn on Slide, foliate is not told to slide');
      const before = await page.run(readingPos);
      expect(await page.run(runCommand, 'orbis-reader:orbis-go-to-next-page'), 'Go to next page was not offered');
      await sleep(800);
      const after = await page.run(readingPos);
      expect(
        after.section > before.section || (after.section === before.section && after.pos > before.pos),
        `sliding, the next page went from ${JSON.stringify(before)} to ${JSON.stringify(after)}`
      );
      const empty = await page.run(emptyPageAtSectionEnd);
      expect(empty < 200, `sliding, the empty page at a chapter's end showed for ${empty}ms`);
      // Page turn and Two-column layout are on the Layout tab in Paged mode only, also when the mode changes while
      // the bar is closed.
      const layout = async () => {
        const { rows } = await page.run(openDisplayTab, 'structure', false);
        await page.run(closeDisplayBar);
        return rows.join(' | ');
      };
      const paged = 'Mode | Page turn | Two-column layout';
      let rows = await layout();
      expect(rows === paged, `in Paged mode, the Layout tab shows ${rows}`);
      await page.run(setDisplay, 'orbis-flow', 'scrolled');
      await sleep(800);
      rows = await layout();
      expect(rows === 'Mode', `in Scrolled mode, the Layout tab shows ${rows}`);
      expect(!(await page.run(paginatorHas, 'animated')), 'in Scrolled mode, foliate is still told to slide');
      await page.run(setDisplay, 'orbis-flow', 'paginated');
      await sleep(800);
      expect(await page.run(paginatorHas, 'animated'), 'back in Paged mode, Slide is not back');
      rows = await layout();
      expect(rows === paged, `back in Paged mode, the Layout tab shows ${rows}`);
      await page.run(setDisplay, 'orbis-page-turn', 'none');
      expect(!(await page.run(paginatorHas, 'animated')), 'with Page turn back on None, the page still slides');
    },
  },
  {
    name: 'with no text margins, pages keep apart at any width, and the place stays',
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      await page.run(setDisplay, 'orbis-columns', '1');
      await page.run(setDisplay, 'orbis-margins', '0');
      await page.run(goToSectionWith, 'Nobody in Marrowgate', 40);
      await page.run(pageGapAt, 900);
      for (let i = 0; i < 3; i++) await page.run(runCommand, 'orbis-reader:orbis-go-to-next-page');
      const before = await page.run(settledPlace, 10_000);
      // Without a gap, the ends of a page's lines show at the edge of the next one.
      for (const width of [900, 520, 900]) {
        const { gap, page: at, pages } = await page.run(pageGapAt, width);
        expect(gap >= 6 && gap < 12, `in a ${width}px pane, pages are ${gap}px apart`);
        expect(at > 1 && at < pages - 1, `in a ${width}px pane, the book went to page ${at} of ${pages}`);
      }
      const after = await page.run(settledPlace, 10_000);
      expect(after.cfi === before.cfi && after.onPage, `the place went from ${before.cfi} to ${JSON.stringify(after)}`);
    },
  },
  {
    name: "text on a book's own backgrounds stays readable in Light, Sepia and Dark",
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/contrast-checks.epub');
      for (const theme of ['dark', 'light', 'sepia', 'dark']) {
        await page.run(setDisplay, 'orbis-theme', theme);
        await sleep(1500);
        const all = await page.run(computedText, 'p, li, td, span, div', 300);
        // Row 10: white words the book sets over a dark picture stay white, in a light theme too.
        const pictured = all.find((r) => r.text.startsWith('Dusk over the north landing'));
        expect(
          pictured?.color === 'rgb(255, 255, 255)',
          `in ${theme}, the words over the picture are ${pictured?.color}`
        );
        const rows = all.filter((r) => r.contrast !== null);
        expect(rows.length > 5, `in ${theme}, too few lines could be measured: ${rows.length}`);
        const faint = rows.filter((r) => (r.contrast ?? 0) < 3);
        expect(
          !faint.length,
          `in ${theme}, ${faint.length} line(s) are below 3 : 1\n  ${faint.map((r) => `${r.contrast} : 1  ${r.text}`).join('\n  ')}`
        );
      }
    },
  },
  {
    name: "the Spacing tab's More page, and a tab that stops above the phone's toolbar",
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      // The rows without the page button, which is first or last depending on the layout — see `buttonAt`.
      const show = (s: { rows: string[] }) => JSON.stringify(s.rows.filter((row) => row !== 'More' && row !== 'Back'));
      /** Where the page button is in the keyboard's order, which is where it shows: first above the rows, else last. */
      const buttonAt = (s: { rows: string[] }) =>
        ['More', 'Back'].includes(s.rows[0])
          ? 'first'
          : ['More', 'Back'].includes(s.rows.at(-1) ?? '')
            ? 'last'
            : 'missing';
      const at = (s: DrawerShown) => JSON.stringify(s.toggle && [s.toggle.x, s.toggle.y]);
      const first = JSON.stringify(['Margins', 'Line spacing', 'Alignment']);
      const more = JSON.stringify([
        'Character spacing',
        'Word spacing',
        'Paragraph spacing',
        'Paragraph indent',
        'Hyphenation',
      ]);

      // A window wide enough for the bar on one line, and for a phone on its side below: the test window's pane is
      // 680px, and a bar narrowed wider than its pane is scrolled sideways to show the button.
      await page.send('Emulation.setDeviceMetricsOverride', {
        width: 1600,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      try {
        // On one line and stacked, a phone's width: More and Back are one button, in one place, and keep the keyboard.
        // 393 is an iPhone 15 upright, where the first page stacks and the More page alone would fit on one line.
        for (const width of [null, 393, 360]) {
          const where = width ? `stacked at ${width}px` : 'on one line';
          await page.run(narrowDisplayBar, width);
          try {
            const main = await page.run(openDisplayTab, 'spacing', false);
            expect(show(main) === first, `${where}, the Spacing tab shows ${show(main)}`);
            // Stacked with room to spare, the button has a row of its own above the rows, which then have the width.
            const expected = width ? 'first' : 'last';
            expect(buttonAt(main) === expected, `${where}, More is ${buttonAt(main)}, not ${expected}`);
            const second = await page.run(pressInDrawer, 'spacing', 'More');
            expect(show(second) === more, `${where}, its More page shows ${show(second)}`);
            expect(second.focused === 'Back', `${where}, More left the keyboard on "${second.focused}", not Back`);
            expect(at(second) === at(main), `${where}, Back is at ${at(second)} and More at ${at(main)}`);
            const back = await page.run(pressInDrawer, 'spacing', 'Back');
            expect(show(back) === first, `${where}, Back shows ${show(back)}`);
            expect(back.focused === 'More', `${where}, Back left the keyboard on "${back.focused}", not More`);
          } finally {
            await page.run(narrowDisplayBar, null);
          }
        }
        // Another tab and back again opens on the first page.
        await page.run(pressInDrawer, 'spacing', 'More');
        await page.run(openDisplayTab, 'font', false);
        const again = await page.run(openDisplayTab, 'spacing', false);
        expect(show(again) === first, `chosen again, the Spacing tab shows ${show(again)}`);

        // A toolbar standing 100 pixels below the tab's top, as Obsidian's does on a phone in landscape, with the bar a
        // phone's width so its rows stack: the tab stops above the toolbar and scrolls, and More stays in view at its
        // end. Without one, the tab is as tall as its rows.
        try {
          await page.run(narrowDisplayBar, 360);
          const top = Math.round(again.top + 100);
          await page.run(fakeMobileNavbar, top);
          const covered = await page.run(openDisplayTab, 'spacing', true);
          expect(
            covered.bottom <= top + 1 && covered.scrolls,
            `with a toolbar at ${top}, the tab ends at ${covered.bottom} and ${covered.scrolls ? 'scrolls' : 'does not scroll'}`
          );
          expect(
            !!covered.toggle?.inView,
            `scrolled to its end, More is out of view: ${JSON.stringify(covered.toggle)}`
          );

          // As wide as a phone on its side, with the same room: the rows go two across, Margins beside Line spacing,
          // and fit without scrolling. More and Back are still one button in one place.
          await page.run(narrowDisplayBar, 760);
          const across = await page.run(openDisplayTab, 'spacing', false);
          expect(
            across.tops[0] === across.tops[1] && across.tops[2] > across.tops[0] && !across.scrolls,
            `on its side, the rows' tops are ${JSON.stringify(across.tops)} and the tab ${across.scrolls ? 'scrolls' : 'fits'}`
          );
          const acrossMore = await page.run(pressInDrawer, 'spacing', 'More');
          expect(at(acrossMore) === at(across), `on its side, Back is at ${at(acrossMore)} and More at ${at(across)}`);
          // Its five rows take three lines, one more than there is room for, so it scrolls and keeps Back in view.
          expect(acrossMore.scrolls && !!acrossMore.toggle?.inView, 'on its side, the More page does not scroll');
          await page.run(pressInDrawer, 'spacing', 'Back');
          await page.run(narrowDisplayBar, 360);

          await page.run(fakeMobileNavbar, null);
          const free = await page.run(openDisplayTab, 'spacing', false);
          expect(
            !free.scrolls && free.bottom > top + 1,
            `with no toolbar, the tab ends at ${free.bottom} and ${free.scrolls ? 'scrolls' : 'does not scroll'}`
          );
        } finally {
          await page.run(fakeMobileNavbar, null);
          await page.run(narrowDisplayBar, null);
        }
      } finally {
        await page.send('Emulation.clearDeviceMetricsOverride');
      }
    },
  },
  {
    name: 'a slider on a one-line tab is long enough to set, and a tab without the room for one stacks',
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      // Wide enough for every tab on one line, as `the Spacing tab's More page` sets it.
      await page.send('Emulation.setDeviceMetricsOverride', {
        width: 1600,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      const MIN = 180;
      try {
        // At 700px the Font tab fit on one line with a 100px slider (about 660px of controls), and with 180px (about
        // 740px) it cannot: as on an iPad mini upright, whose larger touch controls hit the same limit at 744.
        for (const width of [null, 700]) {
          const where = width ? `at ${width}px` : 'wide';
          await page.run(narrowDisplayBar, width);
          for (const tab of ['theme', 'spacing', 'font']) {
            await page.run(openDisplayTab, tab, false);
            await sleep(300);
            const { form, sliders } = await page.run(drawerSliders, tab);
            const short = sliders.filter((w) => w < MIN);
            expect(
              short.length === 0,
              `${where}, the ${tab} tab (${form ? 'stacked' : 'one line'}) has sliders ${sliders}`
            );
            if (!width) expect(!form, `${where}, the ${tab} tab stacked`);
            if (width && tab === 'font') expect(form, `${where}, the Font tab stayed on one line`);
          }
        }
      } finally {
        await page.run(narrowDisplayBar, null);
        await page.run(closeDisplayBar);
        await page.send('Emulation.clearDeviceMetricsOverride');
      }
    },
  },
  {
    name: 'a slider on a stacked tab follows a drag',
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      // A drag is a press, moves and a release, as a mouse makes them. Each move changes the value, and laying the tab
      // out again on each change ended the drag after one step on a tab whose rows stack.
      const drag = async (by: number) => {
        const from = await page.run(firstSlider, 'spacing');
        const x = from.x + 8 + (from.value / from.max) * (from.width - 16);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: from.y });
        await page.send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x,
          y: from.y,
          button: 'left',
          clickCount: 1,
        });
        for (let step = 1; step <= 10; step++) {
          const at = x + (by * step) / 10;
          await page.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved',
            x: at,
            y: from.y,
            button: 'left',
            buttons: 1,
          });
          await sleep(30);
        }
        await page.send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x: x + by,
          y: from.y,
          button: 'left',
          clickCount: 1,
        });
        await sleep(300);
        const to = await page.run(firstSlider, 'spacing');
        const expected = Math.min(from.max, from.value + Math.round((by / (from.width - 16)) * from.max));
        return { from: from.value, to: to.value, expected };
      };
      await page.send('Emulation.setDeviceMetricsOverride', {
        width: 1600,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      try {
        // The More page stacks on a wide pane; its first slider is Character spacing.
        await page.run(openDisplayTab, 'spacing', false);
        await page.run(pressInDrawer, 'spacing', 'More');
        const more = await drag(150);
        expect(
          Math.abs(more.to - more.expected) <= 1,
          `dragged, Character spacing went from ${more.from} to ${more.to}, not about ${more.expected}`
        );
        // The first page stacks at a phone's width; its first slider is Margins.
        await page.run(pressInDrawer, 'spacing', 'Back');
        await page.run(narrowDisplayBar, 393);
        await page.run(openDisplayTab, 'spacing', false);
        await page.run(setDisplay, 'orbis-margins', '0');
        const margins = await drag(80);
        expect(
          Math.abs(margins.to - margins.expected) <= 1,
          `dragged, Margins went from ${margins.from} to ${margins.to}, not about ${margins.expected}`
        );
        const layouts = await page.run(layoutsPerChange, 5);
        expect(layouts === 0, `five changes of a value laid the tab out ${layouts} times`);

        // A pane that grows during a drag, as when a phone's keyboard closes: the tab has the room once it is let go.
        const size = (height: number) =>
          page.send('Emulation.setDeviceMetricsOverride', { width: 1600, height, deviceScaleFactor: 1, mobile: false });
        await size(330);
        await sleep(500);
        const held = await page.run(firstSlider, 'spacing');
        const mouse = (type: string) =>
          page.send('Input.dispatchMouseEvent', { type, x: held.x + 20, y: held.y, button: 'left', clickCount: 1 });
        await mouse('mousePressed');
        await size(900);
        await sleep(500);
        const during = await page.run(drawerRoom);
        expect(during.allowed < during.room - 1, `the tab was laid out during the drag: ${JSON.stringify(during)}`);
        await mouse('mouseReleased');
        await sleep(500);
        const { allowed, room } = await page.run(drawerRoom);
        expect(
          Math.abs(allowed - room) <= 1,
          `after the pane grew, the tab may be ${allowed}px in a room of ${room}px`
        );
      } finally {
        await page.run(narrowDisplayBar, null);
        await page.send('Emulation.clearDeviceMetricsOverride');
      }
    },
  },
  {
    name: 'focus mode hides the toolbar, comes out again, and is not remembered',
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      expect(await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode'), 'Toggle focus mode was not offered');
      await sleep(500);
      const inside = await page.run(focusState);
      expect(inside.focus && !inside.toolbar && inside.exit, `in Focus mode: ${JSON.stringify(inside)}`);
      await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
      await sleep(500);
      const outside = await page.run(focusState);
      expect(!outside.focus && outside.toolbar && !outside.exit, `out of Focus mode: ${JSON.stringify(outside)}`);

      await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
      await sleep(500);
      await page.run(closeBooks);
      await open(context, 'fixtures/annotation-workhorse.epub');
      const reopened = await page.run(focusState);
      expect(!reopened.focus && reopened.toolbar, `reopened, the book is ${JSON.stringify(reopened)}`);
    },
  },
  {
    name: 'focus mode stays on behind another tab, and hears when the book is out of sight and back',
    async run(context) {
      const { page } = context;
      const book = 'fixtures/annotation-workhorse.epub';
      await page.run(closeBooks);
      await open(context, book);
      await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
      await sleep(500);
      await page.run(focusScreenChanges);
      try {
        await page.run(setHistoryEnabled, true);
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        await sleep(500);
        const away = await page.run(focusScreenChanges);
        expect(away.at(-1) === false, `behind another tab, the book was told ${JSON.stringify(away)}`);
        await page.run(showBook);
        await sleep(500);
        const back = await page.run(focusScreenChanges);
        expect(back.at(-1) === true, `back in front, the book was told ${JSON.stringify(back)}`);
        const state = await page.run(focusState);
        expect(state.focus && !state.toolbar && state.exit, `back in front, the book is ${JSON.stringify(state)}`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
      }
    },
  },
  {
    name: 'the page ends above Obsidian’s native buttons on a phone, in both modes and after Focus mode',
    async run(context) {
      const { page } = context;
      const OVER = 150;
      const blank = async () => {
        await page.run(settledPlace, 10_000);
        return page.run(blankBelowText);
      };
      await open(context, 'fixtures/parts-and-chapters.epub');
      await page.run(turnTo, 6, 1);
      const plain = await blank();
      expect(plain < OVER, `the page already ends ${plain}px up, so this shows nothing`);
      try {
        await page.run(nativeButtonsOver, OVER);
        await page.run(turnTo, 6, 1);
        const paged = await blank();
        expect(paged >= OVER, `Paged mode ends ${paged}px up, under buttons ${OVER}px up`);

        // A change of font reloads the book, which is laid out as tall as before.
        const tall = await page.run(textHeight);
        for (const size of ['90', '100']) {
          await page.run(setDisplay, 'orbis-font-size', size);
          await blank();
          const now = await page.run(textHeight);
          expect(tall > 0 && now === tall, `with the font at ${size}% the text gets ${now}px, not ${tall}px`);
        }

        for (const inFocus of [true, false]) {
          await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
          await sleep(500);
          const after = await blank();
          expect(after >= OVER === !inFocus, `Focus mode ${inFocus ? 'on' : 'off'}, it ends ${after}px up`);
        }

        await page.run(setDisplay, 'orbis-flow', 'scrolled');
        const scrolled = await blank();
        expect(scrolled >= OVER, `Scrolled mode ends ${scrolled}px up, under buttons ${OVER}px up`);
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      } finally {
        await page.run(nativeButtonsOver, 0);
      }
      await page.run(turnTo, 6, 1);
      const restored = await blank();
      expect(restored === plain, `with the buttons gone it ends ${restored}px up, not ${plain}px`);
    },
  },
  {
    name: 'on a phone the debug log covers Obsidian’s buttons, and its own button stays above them',
    async run(context) {
      const { page } = context;
      try {
        await page.run(setDeviceValue, 'showDebugButton', true);
        await open(context, 'fixtures/parts-and-chapters.epub');
        for (const system of ['is-ios', 'is-android']) {
          const seen = await page.run(debugLogOnPhone, system);
          expect(seen.gap >= 4, `${system}: the debug button ends ${seen.gap}px above Obsidian's bar`);
          expect(seen.recordingGap >= 4, `${system}: a recording's status ends ${seen.recordingGap}px above the bar`);
          expect(seen.inBody && seen.marked, `${system}: Obsidian doesn't look where the open log is`);
          expect(seen.closeOnTop, `${system}: something covers Close in the log`);
          expect(seen.backInView, `${system}: once closed, the log isn't back in the book's own view`);
        }
        const desktop = await page.run(debugLogOnPhone, null);
        expect(!desktop.inBody, 'on a computer the log opens outside the book’s own pane');
      } finally {
        await page.run(setDeviceValue, 'showDebugButton', false);
      }
    },
  },
  {
    name: 'the page keys turn the page, unless the setting is off',
    async run(context) {
      const { page } = context;
      const book = 'fixtures/parts-and-chapters.epub';
      const turned = async (key: string) => {
        const before = await page.run(readingPos);
        await page.run(pressInBook, key);
        await page.run(settledPlace, 10_000);
        const after = await page.run(readingPos);
        if (after.section === before.section && after.pos === before.pos) return 0;
        // A later section is further on, whatever its position: a page back across a chapter lands on the last page
        // of the one before, scrolled further than the first page of this one.
        return after.section > before.section || (after.section === before.section && after.pos > before.pos) ? 1 : -1;
      };
      await open(context, book);
      await page.run(turnTo, 6, 2);
      const keys: [string, number][] = [
        ['ArrowRight', 1],
        [' ', 1],
        ['PageDown', 1],
        ['ArrowLeft', -1],
        ['PageUp', -1],
        ['ArrowDown', 0],
        ['ArrowUp', 0],
      ];
      for (const [key, expected] of keys) {
        const moved = await turned(key);
        expect(moved === expected, `"${key}" moved the page ${moved}, not ${expected}`);
      }

      await page.run(setDeviceValue, 'keyboardPageTurn', false);
      await open(context, book);
      await page.run(turnTo, 6, 2);
      for (const key of ['ArrowRight', ' ', 'PageDown', 'ArrowLeft', 'PageUp']) {
        const moved = await turned(key);
        expect(moved === 0, `with Turn pages with the keyboard off, "${key}" still moved the page`);
      }
    },
  },
  {
    name: 'the Two-column layout switch turns two columns on and off, and follows a change made elsewhere',
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      await page.run(setDisplay, 'orbis-columns', '2');
      await page.run(openDisplayTab, 'structure', false);
      expect(!(await page.run(flipDrawerSwitch, 'structure', 'Two-column layout')), 'the switch did not turn off');
      expect((await page.run(getDisplay, 'orbis-columns')) === '1', 'turned off, two columns are still stored');
      expect(await page.run(flipDrawerSwitch, 'structure', 'Two-column layout'), 'the switch did not turn on');
      expect((await page.run(getDisplay, 'orbis-columns')) === '2', 'turned on, two columns are not stored');
      // A change from Settings or the palette moves the switch; selecting it then turns it back on.
      await page.run(setDisplay, 'orbis-columns', '1');
      await sleep(300);
      expect(
        await page.run(flipDrawerSwitch, 'structure', 'Two-column layout'),
        'the switch missed a change made elsewhere'
      );
      expect(
        (await page.run(getDisplay, 'orbis-columns')) === '2',
        'after the outside change, two columns are not stored'
      );
      await page.run(closeDisplayBar);
    },
  },
  {
    name: "Obsidian's swipe is off on the secondary bars, the Navigator and the page buttons, and on in the rest of the reader",
    async run(context) {
      const { page } = context;
      await open(context, 'fixtures/annotation-workhorse.epub');
      // Display styles is built on a lazy import, a moment after the book opens.
      await sleep(500);
      const off = [
        '.orbis-level2-toolbar',
        '.orbis-level3-drawer input[type="range"]',
        '.orbis-search-bar',
        '.orbis-goto-bar',
        '.orbis-tts-bar',
        '.orbis-highlight-drawer-row',
        '.orbis-toc-panel',
        '.orbis-toc-items',
        '.orbis-nav-prev',
        '.orbis-nav-next',
      ];
      const on = ['.orbis-toolbar-left', '.orbis-filter-wrapper', '.orbis-toc-backdrop', '.orbis-tts-player'];
      const seen = await page.run(swipeIgnored, [...off, ...on]);
      for (const selector of off)
        expect(seen[selector] === true, `${selector} still takes Obsidian's swipe (${seen[selector]})`);
      for (const selector of on)
        expect(seen[selector] === false, `${selector} lost Obsidian's swipe (${seen[selector]})`);
    },
  },
];
