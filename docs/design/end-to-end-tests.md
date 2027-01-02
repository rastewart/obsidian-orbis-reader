# End-to-End Tests

← [Design Docs](README.md) | See also: [Integration Test Strategy](integration-test-strategy.md), [Test plans](test-plans/README.md)

`pnpm e2e` builds the plugin, starts a separate Obsidian on your computer with a fresh vault of the test fixtures,
runs the end-to-end tests in it, and closes it. It prints a line per test and exits with an error if any fails.

```sh
pnpm e2e                 # every test
pnpm e2e "opens EPUB"    # the tests whose name contains this text (give several to run each one's tests)
pnpm e2e --update        # rewrite the golden files from this run, after checking the change is right
pnpm e2e --keep          # keep the run's vault and Obsidian data afterwards, to look at what a test left
```

A failed test leaves a screenshot of the window in `e2e/.out/`, beside any output that differed from its golden
file.

**Once on each computer, run `pnpm build:fonts` first.** It downloads the fonts Orbis offers into `dist/fonts/`, which
git ignores, and *save as PDF draws with DejaVu from the fonts folder* reads DejaVu from there. Without it that test
fails and says so. It is not skipped, since a skipped test is easy to miss. Run it again when `src/font-pins.ts`
changes.

---

## Where it fits

The unit tests (`pnpm test`) check Orbis's own logic without Obsidian. The end-to-end tests check that the built
plugin works inside Obsidian. They open real books in each format, make marks and write notes, and they catch an
error anywhere in the console. The device test plans cover what neither can reach, which is the browser engines of
iPhone, iPad and Android, and how the reader feels to use.

They run on your computer, **not in CI**. A CI runner offers Linux, which is not a platform Orbis is tested on, and
an unattended Obsidian there would fail for reasons that have nothing to do with Orbis. On your computer they run
the Obsidian you use, on Windows or macOS, and a full run takes about seven and a half minutes on a Mac, build
included. A minute of that is running every command, and twenty-odd seconds reading records; `pnpm e2e "<name>"`
runs one test while you work on it.

In the order of a release (Feature Development Guide, *The order of a release*), they run after CI passes and before
a beta or a release is tagged.

---

## How it works

| File | What it does |
|---|---|
| `e2e/launch.ts` | Finds Obsidian, builds the run's vault and Obsidian data folder, starts Obsidian, and turns the plugin on |
| `e2e/cdp.ts` | Talks to the Obsidian window over the Chrome DevTools Protocol, collects errors, presses keys, takes screenshots |
| `e2e/in-page.ts` | The functions that run inside Obsidian, and the parts of `app` and `OrbisReaderView` they reach |
| `e2e/runner.ts` | The test shape, `expect`, golden files and closing dialogs |
| `e2e/run.ts` | The command. Runs the tests one after another in one window, stops if Obsidian freezes, and lists the known issues |
| `e2e/tests/` | The tests |
| `e2e/golden/` | The output the tests compare with |

**A separate Obsidian.** Obsidian is started with its own `--user-data-dir`, so it runs beside the Obsidian you have
open and shares nothing with it, neither its vault list nor its settings nor its local storage. It never opens your
vaults. Each run gets a new folder under the system's temporary folder, deleted at the end. Its window opens and
closes by itself, and on a Mac it shows as a second Obsidian icon in the Dock while it runs.

**You can work in other windows while it runs**, and cover the test window with them, but leave it open. A minimized
window draws no frames, and the tests that use the mouse or count frames then fail or do not finish. A covered window
would be the same without the switches `launch.ts` starts Obsidian with (`STAY_VISIBLE`).

**The Obsidian version you use.** Obsidian installs updates as an app file, `obsidian-<version>.asar`, in its own
settings folder. The run copies the newest one, so the tests run the version you run rather than the one the
installer came with.

**Finding Obsidian.** The launcher looks where Obsidian installs by default.

| Platform | Executable |
|---|---|
| Windows | `%LOCALAPPDATA%\Programs\Obsidian\Obsidian.exe`, then `C:\Program Files\Obsidian\Obsidian.exe` |
| macOS | `/Applications/Obsidian.app/Contents/MacOS/Obsidian`, then `~/Applications/…` |
| Linux | `/usr/bin/obsidian`, `/opt/Obsidian/obsidian`, `~/.local/bin/obsidian` |

Set `ORBIS_E2E_OBSIDIAN` to the executable to use another. On a Mac it must be the executable inside the app bundle,
not `open -a Obsidian`, which passes its arguments only to an Obsidian that is not already running.

**The vault.** The fixtures git tracks in `test-vault/fixtures`, the same files the fixtures pin covers, so a run
starts from the same state on every computer. The marks and sidecars your own testing leaves there are not tracked,
and not copied. The plugin is installed from the `main.js`, `manifest.json` and `styles.css` that `pnpm build` wrote.

**The trust prompt.** A vault Obsidian has not seen opens in Restricted mode and asks whether to trust its plugins.
The launcher turns community plugins on through Obsidian's plugin manager, which is what answering yes does, and the
dialog is closed with the others.

**Dialogs.** Before each test, and after a book opens, every open dialog is closed with Escape, as a person closes
them. Orbis raises some on its own, among them the welcome and the device-locations and reading-records prompts.
Obsidian's dialogs are `.modal-container`s and Orbis's own are `.orbis-popup`s, placed in the page's body, and both
are looked for. A dialog that Escape does not close fails the test, since a person using the keyboard would be stuck
in it. A test that saves through a dialog presses its main button (`saveDialog`) and picks a choice by its label
(`pickInDialog`), so the dialog itself is tested too.

**Settings are put back after each test.** Before a test the runner takes a copy of Orbis's settings, the plugin's
`data.json` and what this device keeps in local storage, and afterwards it puts back whatever the test changed. So a
test may switch reading records on or turn Link preview off without the next test meeting it. Orbis keeps its device
settings (Link preview, page turning by key, the toolbar's buttons) in memory as well as in storage, so when one of
those changed the runner turns Orbis off and on, which reads them afresh. Three values Orbis changes by itself are left
alone, listed in `OWN_BOOKKEEPING` in `e2e/run.ts`. They are the version it last greeted the device with, the sync
clock, which only moves forward, and the shipped preset it installs again whenever it loads. `ORBIS_E2E_SHOW_RESTORED=1` prints what was
put back after each test.

**Each test starts with no tabs open.** Generate notes and the conversions open what they write beside the book, and
left there those notes pile up in splits until a later book is squeezed into a pane too small for turning a page. The
runner closes every tab before each test (`closeEveryTab`), and `openBook` puts the book's tab in front and focused,
as a person's opening it does.

**Notices.** Obsidian removes a notice after a few seconds, so the launcher keeps each one as it appears, and a test
reads what Orbis said with `noticesSince`.

**Deleting and renaming.** The test vault sends deleted files to its own `.trash`, deleted with the run, never to the
computer's trash, and updates links to a renamed file without asking, as Obsidian's question would wait for an answer.

**Links that leave Obsidian.** No test opens an `obsidian://` link through the system, which could hand it to the
Obsidian you use. `openOrbisLink` calls Orbis's handler in the test window instead, and the link-check test presses
Cancel, never Open.

**Your clipboard.** Electron's clipboard is the computer's, so a test that copies would replace what you copied. Once
Orbis is on, the launcher has `navigator.clipboard` keep the text in the page, where `copiedText` reads it.

**A frozen window.** A layout that never ends stops the window running script, and every wait on it would last
forever. A test that does not finish fails at its time limit (60 seconds, or its own `timeoutMs`). The run then asks
the window for an answer, and if none comes within 5 seconds it reports that Obsidian stopped responding, names the
tests it did not run, and ends Obsidian with every process it started.

**Errors.** Every uncaught exception and every `console.error` during a test fails it, unless the test lists it in
`allowErrors` or it is a known issue (below).

---

## Writing a test

A test file exports a list of tests, named for the file (`bookTests`, `notesTests`). Each has a name and an async
`run`, which gets the page, the vault folder and `golden`. Add the list to `ALL` in `e2e/run.ts`.

```ts
import { openBook } from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

export const bookTests: E2eTest[] = [
  {
    name: 'opens EPUB',
    async run({ page }) {
      const book = await page.run(openBook, 'fixtures/parts-and-chapters.epub', 30_000);
      await dismissDialogs(page);
      expect(book.sections > 0, 'the book has no sections');
    },
  },
];
```

**`page.run(fn, ...args)`** runs `fn` inside Obsidian and returns its result. `fn` crosses as source text, so it can
use only its arguments and the page's globals, never a variable from the test file, and its arguments and result
cross as JSON. Put a function the tests share in `e2e/in-page.ts`, and add what it reaches in Orbis to the
`ReaderView` type there. That type is the list of what the tests depend on, so a refactor that renames one of those
fields knows to change it.

**Wait for a state, not for a time.** Poll until what the test needs is true (a document rendered, the marks
loaded) and fail after a timeout. A fixed sleep is either too short on a slow computer or wastes time on a fast one.
The exception is pacing that stands for a person, such as the gap between two marks.

**Golden files.** `golden('name.md', text)` compares `text` with `e2e/golden/name.md`. The first run writes the
file. Read it before committing it, because from then on the tests hold Orbis to it. Remove what changes from run to
run before comparing, such as today's date. When a change to the output is intended, run `pnpm e2e --update` and
commit the new file with the change.

**Make it fail first.** A new test should fail on the code it guards against. The notes test was checked by putting
the old sort back, and it reported the passages out of book order.

---

## The tests

The tests run in the order below. Running every command is last, because it changes the most settings.

| File | Test | What it checks |
|---|---|---|
| `books.ts` | opens EPUB, MOBI, AZW3, FB2, CBZ | The book renders, has sections, and for text formats has contents and shows text past the cover. A comic shows a page image |
| | every fixture opens, with the contents it had before | Every book git tracks in `fixtures` opens without an error, with no garbled characters, and its title, author and contents match `fixture-contents.txt` |
| | a book closed by its tab leaves nothing running | An EPUB and a comic. Without foliate patch 46 the browser looked for the closed page on every frame |
| `place.ts` | a book reopens where the reader left it | Closed and opened again, a book is at the section and location it was saved at, on a page boundary |
| | a book opened again and again without moving keeps its place, in both modes | Opened three times in Paged mode, then in Scrolled mode. Each time it is where it was left, and that is the place it saves |
| | in Scrolled mode, a scroll after the page was resized is saved, and the next resize keeps it | Resized twice, as a phone's keyboard does, then scrolled: the new place is saved, and resizing again doesn't move the page. Without foliate patch 45 the page jumped back by the whole scroll |
| | a page too short to show text, as with the keyboard up, keeps the place, also through a reload | The page is made 160 px high until foliate reports no text in view. The place saved then is still a paragraph, and the book is there after Orbis reloads |
| | in Scrolled mode, Space and Page Down keep the last lines in view, and Space held goes once | Real key presses. The line at the bottom of the screen, cut off or not, is whole near the top after each, also below an open search bar. The text slides, and Page Up goes back |
| | a book keeps its place when Orbis reloads | Orbis turned off and on rebuilds the book's view at the same place |
| | a book keeps its place behind another tab | The technical book's chapter with a bordered table, hidden behind a note and shown again. Without foliate patch 8 it froze Obsidian |
| | a book left at its cover reopens on the cover page | Without foliate patch 39 the cover was shifted sideways |
| `auto-scroll.ts` | auto-scroll opens paused, and moves the text at the speed on its bar | A notice in Paged mode. In Scrolled mode the text goes at 200 words a minute to within 10%, and faster after **+**. **Pause** and Space stop it, Space held counts once, and Escape closes the bar. The speed is kept |
| | a tap or a click only pauses auto-scroll, and a drag moves the text | Real touches and clicks, on a highlight and in the margin: it pauses and the marks bar stays closed. After a drag the text goes on. With the text still, a click opens the highlight |
| | auto-scroll pauses for selected words and for a dialog, and closes for another bar and for Paged mode | Selected words and a dialog pause it, and Escape in the dialog leaves the bar open. It waits for the command palette and then goes on. It goes on in Focus mode. The search bar, the Go to bar and Paged mode close it |
| | auto-scroll pauses at the end of a section, and Next section goes on moving in the next one | It pauses with the button under the text in view. That button, the bar's button and Space each open the next section, and the text moves there |
| | in Scrolled mode a Next section button follows the text, and changes nothing about the book | It's at the end of the section, isn't in the section's text and leaves its height as it was. A wheel on it scrolls. A click goes to the next section without auto-scroll, and Space then turns the page. The **‹** arrow goes back to the end of the section before, **←** returns, and near the top one Page Up goes back too. It isn't there in Paged mode or after the last section |
| | the place auto-scroll reaches is reported while it moves, kept when the page is laid out again, and saved | The place changes during play. A lower window, a narrower one and larger text move it by at most a few seconds of reading, the place is saved after a pause and as soon as the app is put away, and no reading speed is measured |
| | a book set to open with the auto-scroll bar has it in Scrolled mode, paused, and says nothing without it | In Scrolled mode the bar is open, the text is still and Space plays. In Paged mode and in a comic the bar isn't there, and no notice shows. It opens in Focus mode too. A book opened again in its tab keeps the bar it had |
| | Open with says what the auto-scroll bar needs, only while it is chosen and the display style is in Paged mode | On **Reading behavior** and on **Read in Orbis Reader**. The line goes with another bar, the audio player or Scrolled mode |
| | closing a book while auto-scroll plays stops it, and lets the screen turn off | The lock on the screen is released, and nothing fails once the book is gone |
| `reading-ruler.ts` | the reading ruler leaves whole lines clear, from the first line of a section to the last | The first line is clear at the section's start and the last at its end. In between, three whole lines are clear about a third of the way down, wherever the text stops. The **Next section** button isn't dimmed |
| | the page still works under the reading ruler, and its settings apply to the open book | A wheel and two clicks on a word, both on dimmed text. **Height** and **Dimming** change the open book. With nine lines the handle stays short, and a page with no room for nine has fewer |
| | with auto-scroll the reading ruler stays still while the text moves, and has whole lines once it pauses | At the section's start it goes down the page. Further on it stays still |
| | the reading ruler is only for Scrolled mode, and is hidden during a search | A notice in Paged mode. It goes with Paged mode and with the search bar, and comes back after each |
| | the reading ruler is moved by its handle, and stays there after another section and without the handle | Dragged with a mouse from the first line, and to the bottom and the middle of the page on each side. The arrows can still be selected, and Space still moves the text. With and without the note icons, neither the text nor the scrollbar is covered |
| | in Scrolled mode a new theme leaves the whole section, and the place in it | The section's height and the place stay the same. Its end used to be cut off |
| `navigation.ts` | the chapter and page commands land where they say | Next and previous chapter land on a chapter's first page; next and previous page turn one page |
| | back and forward return across a jump | After a jump from the contents, Go back and Go forward return; a new jump drops the way forward |
| | go to location goes there, and says what it cannot do | 50% lands near the middle; a location past the end and 150% give their messages and keep the bar open |
| | a link copied to a place opens the book there | Copy link to current location, opened through Orbis's link handler, opens the book at that section |
| | the commands offered with a note in front, and with a book | The palette's Orbis commands in each case, matching `commands-offered.txt` |
| `fix-toc.ts` | Fix table of contents finds numbered chapters, leaves out one cleared, and the original comes back | The offer, the dialog, which stays open until the new entries are drawn, the same page after it, an entry leading to its chapter, a note put in its new chapter, the finish-by end point dropped, a recording track for each chapter of a part that is all in one file, a recordings folder of its own, and all of it undone |
| | Fix table of contents keeps the view, records in its own folder, and waits for a recording | Focus mode, the standard view and the full-screen audio player each kept through fixing and restoring, whatever books are set to open in; a recording started after a fix registered in that table of contents' folder; neither command starting during a recording, with the notice that says why |
| | Fix table of contents finds the chapters a book names, and offers nothing in a book that needs none | Seven of nine names found, one kept because its own link works, and the count of the one that isn't; a chapter's text in a second file listed and found under that chapter, and the pages the contents never lists marked **not in contents** in the recording list; no offer in a book with a good contents, where the command says so and opens no dialog; none in a book with no chapters to find, which is searched once; **No chapters found.**; the dialog at a phone's size |
| `listening.ts` | listening leaves out footnote numbers, and reads the sentences beside one separately | With a silent, made-up voice, what it is given to read has no number and ends where the sentence does |
| | the sleep timer finishes the sentence and pauses, waits while paused, and lets the screen turn off | The time on the button doesn't change while paused. In Pocket mode it shows, the command isn't offered and the screen is kept on until the timer ends. There is no notice, and **Play** reads the next sentence |
| | in Pocket mode the screen can turn off when the book ends before the sleep timer does | With a timer in minutes and one in chapters |
| | Pocket mode stays black when settings arrive, and the end of the book waits for unlocking | A beige theme at 60% brightness, which comes back on unlocking. The offer to mark the book finished is for the day the end was read |
| | the sleep timer stops after the chapters asked for, and Play starts the next one | Two chapters, counted down to one. The dialog names the last one, and **Start** plays what was paused |
| | after a chapter ends, the sleep timer and Play start the next one, on screen or not | The dialog names the next chapter. With its page turned to first, and with its heading above its contents link |
| | the sleep timer keeps its number of chapters when the reader goes to another place | The arrows in Scrolled mode, **Previous track**, and a chapter in the navigator that starts partway down a page in Paged mode |
| | the sleep timer has the times from settings and remembers its minutes, and is off after listening closes | Three other times, none outlined until Tab is pressed, the **Minutes** row at the time last started, **Start** playing a book that hasn't played yet, **Turn off**, and no command without the bar |
| | the sleep timer floats over the book while it is set, and opens its dialog | Not in the full-screen player, after **Turn off** or once listening closes |
| | a chapter chosen while listening is the one read, when it starts partway through another file | Both reading modes, with the full-screen player open and closed, then **Previous track** with a recording |
| | the sleep timer counts from a chapter chosen at the top of its file, with the next heading on the same page | The contents entry links to the whole file, so the page's own chapter is the next one |
| | an arrow in Scrolled mode takes the audio along when a sentence ends during the jump | Sentences so short that one always ends while the other file loads |
| | a chapter chosen as the last sentence of a file or a track ends is the one read | Live and with a recording, in both reading modes. The audio used to go on to the next file, and the page with it. A jump within a track that has ended plays on from there |
| | a chapter chosen while the next track loads is the one read | In both reading modes, with a jump that ends before the track has loaded and one that doesn't. The next track used to play, or show its page for a moment |
| | Pause and Play pressed while the next track loads are kept | **Pause** as a track ends, after **Next track** and after choosing a chapter, and **Play** after the sleep timer stops at the end of a chapter, which used to play the finished track again |
| | listening closed while the next track loads stays closed | After **Next track** to a recording and to a live voice, **Previous track**, a skip back into the track before, and a chapter in the navigator. The audio used to play with no bar |
| | a chapter of a MOBI book chosen before its index is ready is read from the page it is on | Only the index knows that the chapter starts partway down its file. It isn't read from the top of the file |
| | the sleep timer pauses a recording between sentences and at the end of its chapter | A silent recording made by the test. It pauses at the start of a sentence, and after a chapter timer the next track is ready at its start |
| | on a small phone the full-screen player shows the chapter name, and its buttons are in reach | A short name has one line and a long one two. The name used to have no height at all |
| `notes.ts` | generate notes lists passages in book order | Three paragraphs marked first, third, then second come out in book order, matching `generate-notes.md`, in a note Obsidian reads without a problem |
| `marks.ts` | marks made in quick succession are all kept | Twenty marks made 5 to 20 ms apart are all held, and all saved, through a reload |
| | copy passage selections gives them in book order | The copy from a MOBI, in book order, matching `copy-passage-selections.md` |
| | generate notes writes one file per chapter | The dialog's *Book folder* choice, from an AZW3, matching `generate-notes-per-chapter.md`, with links that lead somewhere |
| | marks and notes come back in MOBI and FB2, on the same text | Closed and reopened, each mark and note is held, and its stored place still covers the text it marked |
| | a changed or removed mark stays changed through a reload | A mark given another mark, one removed and a note deleted, all as they were left after Orbis reloads |
| | bookmarks are kept, and each copy command lists what the book holds | The bookmark command adds and removes; bookmarks survive closing; the three copy commands say when there is nothing, and match `copy-annotations.md` |
| | save annotations as PDF is offered once a passage is marked | Not for a book with nothing marked, nor with only a bookmark |
| `conversions.ts` | save as Markdown | Twelve exports of eight books in four formats, including the Conversions plan's hard books, each matching its `markdown-*.md`; every note has frontmatter Obsidian reads and no link that leads nowhere |
| | save as Markdown waits for a book being measured | Asked for while the book's location index is held unbuilt, the dialog waits with its notice, and the omnibus's notes still match `markdown-omnibus-epub.md` |
| | a book closed or changed while it is being measured saves no index | An AZW3 book's build is held, and the book is closed or another opens in its tab. Once let go, the build saves nothing, the other book's index is its own, and the AZW3 book opened again has its chapter starts |
| | save as PDF, save annotations as PDF | Each writes a PDF with pages |
| | save as PDF draws with DejaVu from the fonts folder | With DejaVu unpacked into the fonts folder, as a download does, the PDF embeds DejaVu Serif. Needs `pnpm build:fonts` |
| | save as PDF draws the book's text in the font chosen for PDFs | With KaTeX_Main in the fonts folder and chosen in the settings, the PDF embeds it |
| | save as PDF carries the marks, with a cover sheet and a comment per note | Neither appears for a book with no marks |
| | save note as EPUB makes a book that opens | The book's contents match `note-as-epub-contents.txt` |
| | read in Orbis Reader opens a note as a book | The note's prose is in the book shown |
| `epubs.ts` | converting a note again when nothing changed writes nothing | "already up to date", and the book's file untouched |
| | read in Orbis Reader keeps one book per note | Twice on one note leaves one book; a very long note name gives a book name of 80 characters or fewer |
| | a folder of notes becomes one book, a set of books | The folder's book in its index note's order (`folder-epub-contents.txt`); the set's six books and a contents note, and "already up to date" the second time |
| | a note saved as EPUB carries the font chosen for EPUBs, and the book is read in it | With KaTeX_Main chosen in the settings, the book holds it, and opened with the Default font its text is drawn in it |
| `exists.ts` | generating notes again, saving a book as Markdown again | *Save as new version* writes a numbered copy and leaves the first alone; *Replace* (confirmed, for notes) writes over it |
| `search.ts` | search finds a word and a result lands on it | The results match `search-boathouse.txt`, the next Enter shows a page holding a result, and the book then closes without an error |
| | a search with no match finds none, and a new search replaces the last | |
| | advanced search finds marks and notes, and matches case and whole words | Each scope finds only its own kind; Match case and Whole word narrow the results |
| `checks.ts` | hostile-scripts, stylesheet-checks, stylesheet-hazards | Each book's own checks read PASS, none FAIL |
| | an empty file, a file that is not a book, a cut-off EPUB | The tab says why, matching `open-*.txt` |
| `links.ts` | a link out of the book is shown in full before it opens | Each row of `link-checks.epub` but two, matching `link-checks.txt`, which holds its dialog, warnings and which button is red, or the notice refusing a script |
| | a note reference shows its note, and Go and back work | In an EPUB with footnotes, one with endnotes and an FB2, matching `note-previews.txt`; the book does not move until Go |
| | with link preview off, a note reference goes to its note | |
| `display.ts` | the display commands stop at their limits, and the book follows them | Font size 80–300%, line spacing 1–3 with no stray decimals, brightness 20–100%, margins 0–12%, the alignment cycle and its notices; text at 150% is half as large again |
| | drop caps and boxes with a width keep their place | In `body-text-styles.epub`, in both reading modes, two lines are indented beside each drop cap at line spacings from 1 to 2.5. Its top is within about a pixel of the first line's capitals in four fonts, and its foot of the second line up to a spacing of 2. A letter with its own line height keeps it. A box wider than the page is as wide as its column, and a narrow one is in the middle. A full-width box with margins or padding of its own ends inside the column |
| | the reader's alignment and size reach a book's own styles | `body-text-styles.epub`'s justified text goes left while its centered and right-aligned lines stay; `keyword-sizes.epub`'s sizes grow |
| | text on a book's own backgrounds stays readable in Light, Sepia and Dark | Every line of `contrast-checks.epub` that can be measured is at least 3 : 1; the white words over the picture stay white |
| | a slider on a stacked tab follows a drag | Mouse presses, moves and releases, as a person drags: the More page's first slider on a wide pane and Margins at a phone's width each travel as far as the drag. Before the fix each stopped after one step. A changed value does not lay the tab out, and a pane that grows during a drag gives the tab the room once the slider is let go |
| | character, word and paragraph spacing reach the paragraphs, and not the headings | At WCAG 1.4.12's 12%, 16% and 200%, each paragraph's letters, words and the space above it measure that share of its font size; the headings, code in a paragraph and Arabic's letters are unchanged, and at 0 the paragraphs are as they were |
| | paragraph indent sets the paragraphs that follow another, and leaves the rest to the book | In `body-text-styles.epub`'s chapter indented by the book, in both reading modes, each value sets where the first letter is drawn in the paragraphs that follow another. The ones after the heading and at a scene break, and one the book leaves flush after verse, have none. The quotation, verse, list and hanging lines do not move, and **Follow the book** puts every indent back. In a chapter with a blank line between every two paragraphs, only the first and the one after two blank lines have none. In a chapter that spaces its paragraphs, all but the first are indented |
| | bold text thickens all the book's text, and is gone when off | Paragraphs and headings are drawn with an outline when on, as wide for a heading's size as for a paragraph's, and none when off |
| | with no text margins, pages keep apart at any width, and the place stays | One column at 0%: at least 6px between pages in a 900px pane, a 520px one and at 900px again, on the same page. Without it, the ends of a page's lines showed at the edge of the next |
| | page turn slides in paged mode only, and the page still turns | Slide tells foliate to animate, and the next page still lands; no blank page is slid to at a chapter's end; Scrolled mode and None turn it off, and the Layout tab shows Page turn and Two-column layout in Paged mode only, also when the mode changes while the bar is closed |
| | the Spacing tab's More page, and a tab that stops above the phone's toolbar | The first page is Margins, Line spacing and Alignment; on one line, stacked at an iPhone 15's width and narrower (with More on a row of its own above the rows, first for the keyboard), and two across, More and Back are one button in one place that keeps the keyboard; with a stand-in for Obsidian's mobile toolbar, a phone-width tab stops above it and scrolls with More still in view, and a tab as wide as a phone on its side puts its rows two across: the first page fits, and the More page scrolls with Back still in view |
| | focus mode hides the toolbar, comes out again, and is not remembered | |
| | focus mode stays on behind another tab, and hears when the book is out of sight and back | Opens the reading history view and returns. What a phone or tablet does with it, showing and hiding Obsidian's bars, is in the unit tests |
| | on a phone the debug log covers Obsidian’s buttons, and its own button stays above them | The page dressed as an iPhone, then an Android phone. The debug button and a recording's chip end above Obsidian's bar. The open log is a marked element of `body`, with nothing over **Close**, and goes back to its view when closed. On a computer it stays in the pane |
| | the page keys turn the page, unless the setting is off | Right, Space and Page Down forward; Left and Page Up back; Up and Down not; none of them with the setting off |
| | a slider on a one-line tab is long enough to set, and a tab without the room for one stacks | Wide, Theme, Spacing and Font are each on one line with no slider under 180px; at 700px, where the Font tab fit on one line with a 100px slider, it stacks |
| | the Two-column layout switch turns two columns on and off, and follows a change made elsewhere | Selecting the switch stores one column and then two; after a change made outside the bar, the switch shows it |
| | Obsidian's swipe is off on the secondary bars, the Navigator and the page buttons, and on in the rest of the reader | The display style bar's tabs and sliders, the search, Go to and listening bars, the marks bar, the Navigator and the ‹ › page buttons are inside a `data-ignore-swipe`; the primary toolbar, the page, the page beside the Navigator and the full-screen player are not |
| `toolbar.ts` | on a narrow screen the toolbar keeps the outer buttons, the same number on each side, and the ⋯ menu has the rest | At 300px, with and without a phone's styling, no button is under the progress indicator. Widened again, all are back |
| | a button hidden in settings is in the ⋯ menu | Bookmark hidden, and Auto-scroll shown |
| | the toolbar and its preview follow the list in settings, at once and after a restart | With the book open: Navigator moved by its arrow, Bookmark turned off, then taken out of the ⋯ menu. The link leads to Reading behavior. Then a saved order after a restart, wide and at 300px, which the buttons that are off follow in the ⋯ menu. The preview has what the toolbar has each time, and stays under the page's title as the page scrolls |
| | the progress indicator is on the left, in the center, on the right or off, with the buttons away from it | Chosen in Reading behavior with the book open, wide and at 300px. The arrow keys go in the order on screen |
| | the list in settings names the buttons that do not fit, and has a line at the middle | At 300px, with the indicator at each place. The buttons marked **Doesn't fit** are the ones that the preview has in the menu, and are next to the line. The line has as many buttons that are on before it as after it, or one more, also after one is moved, dragged across the line or turned off. A phone's cover doesn't hide the page's title |
| | with the progress indicator off, a phone has room for ten buttons, and the preview has the same gap | All but Reading ruler and Scrolled mode turned on, at 412px, 384px and 340px with a phone's styling. At 340px two don't fit |
| | in Focus mode the progress indicator has a place of its own, and each command changes one of the two | Chosen in Reading behavior with the book in Focus mode, wide and at 360px. A command for the one that isn't on screen shows a notice |
| | the progress indicator is easy to select when it is blank, and a swipe on it is not one of Obsidian's | At 412px with a phone's styling. On the toolbar, at each place, its area is at least 100px by 40px, blank or not, and covers no button. In Focus mode it is the full width while blank, and only around the text otherwise. Both are inside a `data-ignore-swipe` |
| | the Scrolled mode button changes the mode and back at the same place, and a comic has no such mode | Selected four times. Paged mode has the same page each time, and Scrolled mode starts on its first line or the one after. In a CBZ book it shows a notice and changes nothing |
| | the Go to location button opens and closes its bar | |
| `palette-commands.ts` | the page-numbers commands turn page breaks on and cycle page numbers or locations | The page breaks show, go with **Locations** and come back, and the notice names the value |
| | the display commands change the book, and say what they changed when the page does not show it | Bold text changes the text and is stored. Paragraph indent, hyphenation, page turn and the listening speed say their new value |
| | the auto-scroll and reading ruler commands work with the bar closed, and change the open book | A notice in Paged mode. In Scrolled mode the text moves from a closed bar, the speed changes without a pause, and the same command pauses it. From Obsidian's own palette they do the same. The ruler's height, dimming and handle change in the open book, and each notice names the value |
| | the selection commands copy, look up and add a note to the selection, and say when nothing is selected | The clipboard, the **Look up** dialog and the note editor for a selected sentence, and a recall list entry made, opened, edited and deleted |
| `fonts.ts` | a font put in the fonts folder is offered in the Font list and draws the book | Four faces written into the vault, as sync or an import writes them |
| | a face that arrives after its font reaches the chapter already open | Regular, then Bold, with the book open. The chapter has both weights |
| | a font in use that is not in the vault is offered as not on this device | |
| | moving the fonts folder in the file explorer moves the setting with it, and its fonts stay offered | |
| | a vault font draws a book in an Obsidian window of its own | |
| `resilience.ts` | a renamed or moved book keeps its marks and place | Its reading data takes the new name and the new folder, and the book reopens with its mark at its place |
| | a deleted book takes its reading data with it | With the notice the plan quotes |
| | damaged reading data is written again from the marks | A `.orbis` emptied or not JSON is written again with its marks; a damaged place opens the book at its start |
| | the reading data folder mends itself | The readme is put right and comes back, the page index is rebuilt, and the folder deleted while Obsidian runs comes back |
| | scan annotation data finds nothing wrong | |
| | a mark made on a whole paragraph is stored over its text | A range on the paragraph element, as the listening player's paragraph mark makes from a recording |
| | scan puts a mark and a note stored empty back on their passages | Offered as *can be repaired*, and after **Repair** each covers its passage, through a reload |
| `records.ts` | reading records follow the marks and notes, and keep what the reader wrote | A record per mark and note, with its bases; a changed mark updates it and keeps the reader's line; a record nobody wrote in goes with its mark, one they did stays, orphaned |
| `book-sources.ts` | book sources are browsed, searched and downloaded from, against a small feed served on this computer | One request for each page and none on opening; the place and the selected books stay behind another tab; a download goes on there, and stops with the tab; **Open** in the report opens the book in another tab, and says so when the file has moved; the tab follows its settings; a removed download keeps its data, title note and totals, and downloading it again brings back its marks and place; its data goes with its record, or when the book is deleted in the file list; the history is searched, shown for one source and sorted, and acts only on the books showing |
| `library.ts` | a book is cataloged, and its status and rating set from the reader | The title note matches `catalog-title-note.md`; status and rating are written to it, and a rating cleared |
| | a bookshelf shows the cover of a book you select, and the keyboard goes along it | Only one book is out at a time, and selecting its cover or pressing Escape puts it back. Tab stops once, the arrows, Home and End move, and Enter takes a book out. A select that closes the **⋯** menu leaves the book out, and the next one puts it back. The panel's button opens the title note |
| | the spines on a bookshelf take their colors from the covers | A white cover with a red block gives a red spine and a blue one a blue spine. A damaged image keeps the color made from the title, and shows a drawn cover |
| | Show all on a bookshelf fills several shelves, and a book moves only its own shelf | It's offered with no limit on the titles. Not every book is on the page, no shelf on the screen is empty, and no book on another shelf moves |
| `sync.ts` | another device's mark appears in the open book | A device file written under another device's id, as the Sync plan's first run does. The mark appears without reopening, on its text |
| | the Devices page lists the devices in the vault, and mutes one | This device is first, a device with a record has its version and **Mute alerts**, and one known only by a file has its ID and no button. Muting one changes its button and line, is stored, and keeps the keyboard on the button |
| | the update reminders have a switch each, shown while configuration is shared | Both are hidden while configuration isn't shared, and on when it is. Turning one off is kept, and leaves the other on |
| `whats-new.ts` | the update notice opens What's new, which pages through the releases at one size and leaves out Maintenance | From the developer command's notice, the dates, Older and Newer, the switch, and the keyboard on Close |
| `commands.ts` | every command runs without an error | Each command the palette offers with a book open, toggles twice. Three are left out, each with its reason in `SKIP` |

Each of the first set of tests was made to fail first, on the code it guards; for the hostile book that needs both of
desktop's protections removed, which was not done. It passes here because nothing got through, which proves least on
desktop, and its device run is still the check that matters. The second set was written against the test plans and
checked against what the plans say, and three of its tests found the bugs below on their first runs; not every one of
them has been made to fail on purpose.

**Helpers that mark and note.** `markParagraphs` and `noteParagraph` select a paragraph from its first character to its
last, as a person's selection runs. A range on the paragraph element itself, `(p, 0)` to `(p, n)`, is stored with its
start and end at the same place (see *What the tests found*).

---

## Known issues

`KNOWN_ISSUES` in `e2e/run.ts` lists errors Orbis is known to report that are not fixed yet. One of them is printed as
seen rather than failing the run, so the run stays a reliable yes or no while the bug stays in view. Remove an entry
with its fix.

The list is empty. Each entry so far was an error from foliate's paginator, fixed in the fork (its
`ORBIS-CHANGES.md`).

- **The paginator walked a chapter's document before the document had a body**, in about one run in three. Fixed by
  foliate patch 40.
- **A frame closed mid-load unobserved a document with no body.** Its `destroy` passed `document.body` to
  `ResizeObserver.unobserve` while the chapter was still loading. Fixed by foliate patch 41.
- **A resize while the paginator had no section reported a place in it.** Closing a book's tab mid-load left the
  paginator's section index at -1 or undefined, and the view's `getCFI` read `book.sections[index].cfi` for it. Fixed
  by foliate patch 42.
- **A reloaded chapter frame could throw instead of going to the chapter's start.** Patch 12 carries the place a
  frame was showing into the fresh copy the browser reloads, as a CFI path. The path is looked up later, outside
  patch 12's `try`, and one leading into an element the copy has empty threw (`Cannot destructure property
  'nodeType' of 'undefined'`). Seen once, in *the reading data folder mends itself*. Fixed by foliate patch 44;
  `reloaded-frame-anchor.test.ts` reproduces the throw.

The second and third came from a book's tab closing while foliate was still at work, which *the reading data folder
mends itself* and *a deleted book takes its reading data with it* meet.

---

## What the tests found

Writing them turned up these, each fixed with its test.

- **Marks made quickly could lose one.** Each save announces that the book changed, and the view reloaded its marks
  from the file, dropping one made while an earlier save was still being written. Fixed in `AnnotationController`
  (`savesInFlight`); *marks made in quick succession are all kept*.
- **Save as Markdown pressed early wrote other notes.** Saving before the dialog had named the book's unlisted
  sections wrote them as `Section 4` and split the book differently. Fixed in `BookExportModal` (`naming`);
  *save as Markdown: technical-book.epub*.
- **Closing a book with search results threw an error for each.** Fixed in `SearchController` (`forgetAnnotations`);
  *search finds a word and a result lands on it*.
- **The paginator's error on a document with no body.** foliate patch 40, above.

The second set found these.

- **A paragraph marked while a recording played was stored as an empty range.** With the mark button set to
  **Paragraph**, the listening player marks a recorded track's paragraph by the element itself
  (`enclosingBlockRange`), from `(p, 0)` to `(p, n)`. `tightenRange` left such a range alone when its text had no space
  at either end, and its CFI came out with the same start and end, `epubcfi(/6/10!/4,/4,/4)`. The mark and the note
  were saved, but showed nothing, and Scan annotation data for problems called them broken ranges. The live voice
  marks by the text and was never affected. Fixed in `tightenRange`, which now moves an end on an element onto its
  text; *a mark made on a whole paragraph is stored over its text*. A mark already stored this way still names its
  paragraph, so the scan now offers **Repair** for it when the paragraph's text is the text it stored
  (`collapsedElementPath`); *scan puts a mark and a note stored empty back on their passages*. The test helpers had
  made such marks too, and the golden files carrying a mark's link held these empty ranges until they changed.
- **A space in a link's host was a web page on desktop.** Row 17 of `link-checks.epub`, `https://exa mple.com/`, was
  shown as a web page at `exa%20mple.com` with Open, where Safari refuses the address. `readLinkAddress` trusted
  `new URL()`, and Chromium accepts a space in a host by encoding it. Fixed by checking the host before parsing;
  *a link out of the book is shown in full before it opens*.
- **A chapter Calibre split in two was two chapters.** Calibre gives the second file of a split chapter the first's
  `<title>`, and with no heading of its own that title was its name, so `continuationSections` kept it as a section of
  its own, with a second heading, `# Chapter 3, Calibre Body Anchors`, in the note. A file whose heading repeats the file just before it now
  continues it; *save as Markdown: calibre-body-anchors.epub as one note*.
- **Two errors from foliate when a book's tab closed mid-load.** foliate patches 41 and 42, above.
- **Save as Markdown asked for before the location index was built split a book differently.** `sectionContinues`
  answers from the location index, which a book builds in the background the first time it is opened, and says no
  section continues until then. Asked for before that, a file that continues a chapter (`omnibus.epub`'s *This file
  continues*) was listed and written as a note of its own, `013 - Section 13`, and Save as PDF split it the same way.
  Rare on a computer, likelier with a large book opened first on a slow phone. Both dialogs now wait for the index,
  with the notice *Preparing the chapter list…*, for as long as it is being built (`waitForIndex`, at most two
  minutes); a book already measured opens them at once, as before. *save as Markdown waits for a book being
  measured* holds the build so this happens every run, and the other Markdown tests no longer wait for the index
  themselves.

And this, left as it is by choice.

- **A note's preview can run on into the notes after it.** In `endnotes.epub` and `fb2-notes.fb2` the notes are
  siblings, and the preview reads on from its target to its length limit, as it does for any link, so it shows the
  note and then the ones after it; `footnotes.epub`'s holds one note (`note-previews.txt`). Ending the preview at the
  note's end, as Save as Markdown does, would hide a note's later paragraph styled differently from its first, as
  Note 2-2 in `endnotes.epub` has. Showing too much costs little; hiding part of a note costs more.
