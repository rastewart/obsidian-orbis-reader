# Test plan — Reading a book

← [Design Docs](../README.md)

Opening a book in each format, turning pages, the two layouts, jumping around the book and back again, the Navigator, the progress indicator, the image viewer and the toolbar. What a user sees is in the guides: [Reading a book](../../guide/reading-a-book.md), [Reading progress](../../guide/reading-progress.md) and [Format support](../../guide/format-support.md).

**Not here:** Focus mode, display settings, search, marks and notes, and another device's reading location. Each belongs to its own page.

---
## Where each step runs

Every step carries one tag.

| Tag       | Run it on                                                    |
| --------- | ------------------------------------------------------------ |
| `once`    | Any one device. The result does not depend on the device     |
| `each`    | Every device: Mac, Android, iPhone and iPad                  |
| `desktop` | The Mac — a pointer and a keyboard                           |
| `mobile`  | Android, iPhone and iPad — touch                             |
| `phone`   | Android and iPhone — a phone-sized screen                    |
| `ipad`    | The iPad                                                     |
| `android` | Android                                                      |

---
## Setup

- [ ] `once` In `test-vault/fixtures/!orbis-data/`, delete every file whose name starts with `First-Open.epub`, so the book opens as if for the first time. On a device synced from the Mac, check they have gone there too.

- [ ] `once` In **Settings → Orbis Reader → Appearance → Toolbar**, every button is on except **Auto-scroll**, **Reading ruler**, **Go to location** and **Scrolled mode**, in their first order. In **Reading behavior**, **Turn pages with the keyboard** and **Link preview** are on, every mode under **Reading progress indicator** is on, **Page numbers or locations** is **Page numbers**, and **Show page breaks in the text** is off.

- [ ] `once` In **Display style → Layout**, **Mode** is **Paged mode** and the two-column button is off. The steps below start from there.

---
## Opening a book

- [ ] `each` Open `First-Open.epub`. The book renders at its first page with no error notice. While it loads, the toolbar's progress indicator shows numbered steps, **1/6 preparing…** to **6/6 opening book…**; on a fast machine they pass too quickly to read, and the book rendering is the pass.

- [ ] `once` A `First-Open.epub.orbis` file now exists in `fixtures/!orbis-data/`, beside a `First-Open.epub.location.<device>.json` for the device you opened it on.

- [ ] `each` Turn five pages, close the book's tab and open the book again. It reopens at the page you left, not at the start.

- [ ] `each` Open `annotation-workhorse.mobi`, `parts-and-chapters.azw3` and `parts-and-chapters.fb2` in turn. Each renders, turns pages, and has a contents list on the Navigator's **Contents** tab.

- [ ] `once` Open `cafe-and-co.mobi`. The Navigator's **Contents** tab lists **Crème Brûlée & Coffee**, **Señora Muñoz’s Table**, **Smørrebrød & Søren** and **Œuvres & Hors-d’œuvre**. Add the book to the Library: it is **Café & Co.**, by **Zoë Lefèvre & Søren Ågård**. Nowhere does `&amp;` show, or a letter as two odd characters such as `Ã©`.

- [ ] `desktop` Open `technical-book.epub` and, on the **Contents** tab, go to **Records and Fields**, which holds a ruled table. Open any other note in a second tab and switch between the two tabs several times. Obsidian stays responsive, and the book comes back on the same page. A table with borders in a hidden book used to freeze Obsidian on the switch.

- [ ] `once` Open `sample-comic.cbz`. The pages are images and turn like any book's, and pages 2 to 6 each show their number large in the middle.

- [ ] `desktop` In `sample-comic.cbz`, in a pane wider than tall, turn **Two-column layout** on: pages 2 and 3 show side by side. Turn it off: one page shows, at once, without reopening the book, and each page turn moves one page, 2 to 3 to 4. Make the pane narrow and tall: one page shows either way. Pressing on a page selects no text, and no marks bar appears.

---
## Turning pages

Use `annotation-workhorse.epub` from here on.

- [ ] `each` Select the right edge of the page: it turns forward. Select the left edge: it turns back.

- [ ] `mobile` Swipe left and right. The page turns with the swipe, in both directions.

- [ ] `mobile` Open `sample-comic.cbz` and swipe left and right, with long swipes and short, quick flicks. The page turns with the swipe, in both directions, one page per swipe, and the image viewer does not open. Tap a page: the image viewer opens.

- [ ] `desktop` Open `technical-book.epub` at its cover with **Two-column layout** off, in a pane much wider than tall. The cover keeps its shape, centred, and is not stretched across the page.
- [ ] `desktop` Close `technical-book.epub` while its cover shows, and open it again, with **Two-column layout** on and then off. The cover is where it belongs from the first moment: centred in one column, in the left column of two. It is not shifted sideways until a page turn.

- [ ] `each` Turn **Show page arrows** off in **Settings → Orbis Reader → Reading behavior**. The ‹ and › disappear from the open book at once, and on the Mac they stay hidden with the pointer over them. Select where each one was: the right edge still turns forward and the left edge back. Turn it back on: they return.

- [ ] `once` With **Show page arrows** off on one device, open the same book on another. Its arrows still show: the setting is per device. Turn it back on.

- [ ] `desktop` Right arrow, **Space** and **Page Down** each turn forward; left arrow and **Page Up** turn back. Up and down arrows do not turn the page.

- [ ] `desktop` In **Scrolled mode**, press **Space**. The text slides up, and the last two lines you could see are now at the top. Press **Page Up**: it slides back. Hold **Space** for a second: it moves once. Open the search bar, select the page and press **Page Down**: the last lines are just below the bar, not behind it. Set **Mode** back to **Paged mode**.

- [ ] `desktop` Turn **Turn pages with the keyboard** off in **Settings → Orbis Reader → Reading behavior**. None of the five keys above turns the page now — the arrows, **Space**, **Page Up** or **Page Down** — and a hotkey you have bound to one of them runs instead. Turn it back on.

- [ ] `once` Run **Go to next chapter** and **Go to previous chapter** from the command palette. Each lands at the start of the next or previous chapter. Run **Go to next page** and **Go to previous page**: each turns one page.

---
## Two layouts

- [ ] `each` Open **Display style → Layout**. **Mode** reads **Paged mode**, and beside it is the two-column button. Set **Mode** to **Scrolled mode**: the book reflows into one scrolling column at about the same place, and the two-column button disappears.

- [ ] `each` Scroll down through the end of a chapter into the next, then back up. The text scrolls smoothly and the chapter changes without a page break.

- [ ] `each` Set **Mode** back to **Paged mode**. The book returns to pages at about the place you had scrolled to, and the two-column button is back.

- [ ] `once` Run **Toggle scrolled mode** from the command palette: the book scrolls. Run it again: back to pages.

- [ ] `each` In the book's **More options** menu, select **Scrolled mode**: the book scrolls, at the same place. Open the menu again: **Scrolled mode** has a check. Select it: the book is back on the same page.

- [ ] `once` In **Appearance → Toolbar**, turn on **Scrolled mode**. The button is before **Display style**, and is highlighted in **Scrolled mode** only. Select it a few times: the place stays the same. Change **Mode** on the **Layout** tab: the button follows. Turn it off again.

- [ ] `once` Open `sample-comic.cbz` and run **Toggle scrolled mode**. A notice says that Scrolled mode isn't available for this book. Open another book: its mode has not changed.

- [ ] `phone` In **Scrolled mode**, scroll to the middle of a chapter. Open the command palette and wait two seconds with the keyboard up. Run **Reload app without saving**. The book opens where you were, not at the start of the chapter. Do the same in **Paged mode**.

- [ ] `desktop` Turn the **Two-column layout** switch on, with the reader pane wide. The page shows two columns of text. Narrow the pane until it is too small for two: it falls back to one. Widen it again, then turn the switch off to go back to one column.

- [ ] `phone` Turn the **Two-column layout** switch on in portrait: one column still shows, since a phone is too narrow. Rotate to landscape: two columns, and the **Layout** tab's three rows fit above Obsidian's toolbar. Rotate back, and turn the switch off.

- [ ] `mobile` Rotate between portrait and landscape a few times. The book reflows each time and stays at about the same place.

- [ ] `once` Run **Toggle column layout** from the command palette. It turns the two-column preference on, and running it again turns it off.

---
## Auto-scroll

Use `long-chapter.epub`, and go to **Chapter Two**.

- [ ] `each` In **Paged mode**, open the book's **More options** menu and select **Auto-scroll**. A notice says it is only available in **Scrolled mode**. Set **Mode** to **Scrolled mode** and select it again: a bar opens under the toolbar with a play button, **200 wpm** between **−** and **+**, and **×**. The text does not move.

- [ ] `each` Select **Play**. The text moves up smoothly, without jerks or jumps, for at least a minute. The progress indicator changes as it goes. Select **−** and **+**: the speed changes by 25 at once, and **+** stays in the same place under the pointer.

- [ ] `mobile` While the text moves, tap the page. It pauses, and nothing else happens. Tap **Play**, then tap in the margin beside the text: it pauses there too. Highlight a sentence, select **Play** and tap the highlight: it pauses, and the marks bar does not open. Tap the highlight again: the marks bar opens.

- [ ] `mobile` While the text moves, drag it down a few lines and lift your finger. The text goes on from there. Flick it: it goes on once the glide ends. Swipe ten times in a row, slowly and then quickly: every swipe moves the text as far as with auto-scroll paused. Put a finger down and keep it still for a moment: the text waits.

- [ ] `desktop` While the text moves, scroll with the wheel or trackpad: it goes on from there. Press **Space**: it pauses. Press **Space** again: it plays. Click the page: it pauses. Press **Escape**: the bar closes.

- [ ] `each` While the text moves, select a word. It pauses, and the marks bar opens. Select **Play**: the selection clears and the text goes on. Open the Navigator, then a dialog: each pauses it, and the bar is still there afterward.

- [ ] `each` Go to another tab and come back, then to another app and come back. Each time auto-scroll is paused where you left it.

- [ ] `mobile` Set the device to turn its screen off after 30 seconds. Select **Play** and leave it for a minute: the screen stays on. Pause, and leave it again: the screen turns off.

- [ ] `each` Open `footnotes.epub` in **Scrolled mode** and go to **Chapter Three**, which is about two screens long on a phone. Scroll to the end: **Next section** is below the last line, clear of Obsidian's buttons. Select it: **Chapter Four** opens at its top and the text does not move. On a phone, start a swipe on the button: the text scrolls.

- [ ] `each` From the top of **Chapter Four**, select **‹**: the end of **Chapter Three** shows, with **Next section** in view. Go to the middle of a chapter and select **‹**, then **←**: you are back in the middle of that chapter. On a computer, go to the top of a chapter and press the left arrow once: the end of the chapter before shows.

- [ ] `each` Go back to **Chapter Three**, open auto-scroll and select **Play**. At the end the text stops with **Next section** in view, and the play button is now a **Next section** button. Select the one below the text: **Chapter Four** opens and moves. At its end, use the one on the bar. On a computer, also use Space.

- [ ] `each` Do the same in Focus mode: **Next section** is in view whole, clear of the progress indicator.

- [ ] `mobile` Set the device to turn its screen off after 30 seconds and the speed to **100 wpm**. Let auto-scroll reach the end of a section and leave it: the screen stays on for about a minute after the text stops, then it turns off.

- [ ] `once` Open `volumes.epub` at its cover, open auto-scroll and select **Next section**. The next section opens at once and moves.

- [ ] `once` Go to the last section of the book and scroll to its end. There is no **Next section** button. Select **Play**: a notice says that you are at the end of the book.

- [ ] `each` Select **Play** for a minute, then close the book without pausing. Open it again: it opens within a line or two of where you were.

- [ ] `each` Set the speed to **250 wpm**, close the book and open another in **Scrolled mode**. Open auto-scroll: it is paused at **250 wpm**. Open the listening bar: the auto-scroll bar closes. Set the speed back to **200 wpm**.

- [ ] `once` In **Appearance → Toolbar**, turn on **Auto-scroll**. The button is next to **Listen**, and is no longer in the **More options** menu. Turn it off again.

- [ ] `each` In **Reading behavior**, set **Open with** to **Auto-scroll bar**. In **Scrolled mode**, close the book and open it again: the auto-scroll bar is open and the text is still. Select **Play**: the text moves. Set the mode to **Paged mode**, then close the book and open it again: there is no bar and no notice. Under **Open with**, a line says to set **Reading mode** to **Scrolled mode**. Set **Reading mode** in **Appearance**, then go back: the line is gone. Set **How the book opens** to **Focus mode** and open the book again: it is in Focus mode with the auto-scroll bar. Set both back to **Standard mode** and **No bar**.

- [ ] `once` Open `sample-comic.cbz` and run **Toggle auto-scroll**. A notice says it isn't available for this book.

---
## Reading ruler

Use `long-chapter.epub`, and go to **Chapter Two**.

- [ ] `each` In **Paged mode**, open the book's **More options** menu and select **Reading ruler**. A notice says it is only available in **Scrolled mode**. Set **Mode** to **Scrolled mode** and select it again: the first three lines are clear, and the rest of the page is dimmed. The page arrows, the toolbar and the scrollbar are not dimmed.

- [ ] `each` Scroll slowly down two screens. The clear part goes down the page to about a third of the way, then stays there. Each time the text stops, three whole lines are clear and none is cut. Nothing flickers or jumps while you scroll.

- [ ] `each` Scroll to the end of the chapter. The clear part goes down to the last line. **Next section** is not dimmed. Select it: **Chapter Three** opens with its first lines clear.

- [ ] `each` Highlight a sentence in the dimmed part of the page, then select the highlight: the marks bar opens. On a phone, start a swipe on the dimmed part: the text scrolls as usual.

- [ ] `each` Open the auto-scroll bar and select **Play**. The text moves through the clear lines, which stay still. Pause: they move a few pixels at most, to whole lines. Close the bar: the ruler is still on. Turn the ruler off while the text moves: the text goes on.

- [ ] `each` Open the search bar: nothing is dimmed. Close it: the ruler is back. Select **Play** on the listening bar: nothing is dimmed. Pause: the ruler is back.

- [ ] `each` In **Reading behavior**, under **Reading ruler**, set **Height** to **1 line**, then **9 lines**, and **Dimming** to **Light**, then **Strong**. The open book changes each time. Set them back to **3 lines** and **Medium**.

- [ ] `phone` Set **Height** to **9 lines**. Swipe up and down on the right edge of the page, beside the clear lines but above and below the handle: the ruler stays where it is. Turn the phone sideways: there are fewer clear lines, and the rest of the page is still dimmed. Turn it back: there are nine again. Set **Height** back to **3 lines**.

- [ ] `each` With the ruler on, change **Reader theme** to a light one, a dark one and **Match Obsidian's theme**. The dimmed text fades into the page each time. Scroll to the end of the chapter: all of it is there, with **Next section** below the last line. Change **Font size** and **Line spacing**: three whole lines are clear.

- [ ] `each` Start Focus mode. The ruler stays on, with whole lines clear, and the controls over the page are not dimmed. Exit Focus mode. On a phone, turn it sideways and back.

- [ ] `each` Drag the handle beside the clear lines, on the right, up and down the page. The clear lines go with it, and settle on whole lines when you let go. Nothing else happens: no side panel opens and the text does not move. Scroll on: the ruler stays where you put it.

- [ ] `each` Go to the start of a chapter. The first lines are clear. Drag the ruler to the middle of the page and scroll slowly: it stays there. Scroll to the end: the last line is clear. Go to the next chapter: its first lines are clear, and further on the ruler is in the middle again.

- [ ] `each` In **Reading behavior**, under **Reading ruler**, set **Handle** to **Left**. The handle is on the left, and covers no text. Drag the ruler beside the **‹** arrow: both can be used. Set **Handle** to **Off**: the handle is gone and the ruler stays. Reload Obsidian: the ruler is still there. Set **Handle** to **Right**.

- [ ] `each` In Focus mode, drag the ruler to the top and the bottom of the page and back. At the top on the right, the handle is below the **←** button when that shows.

- [ ] `each` Close the book and open another in **Scrolled mode**: the ruler is on there too. Turn it off, and reload Obsidian: it is still off. The other devices keep their own setting.

- [ ] `once` Open `footnotes.epub` in **Scrolled mode** with the ruler on, and go to a section that fits on the screen. Nothing is dimmed. Turn the ruler off and on there: a notice says *Reading ruler: on*.

- [ ] `once` Open `body-text-styles.epub` in **Scrolled mode**. Scroll past a heading, a drop cap and small text: whole lines are clear each time you stop.

- [ ] `once` In **Appearance → Toolbar**, turn on **Reading ruler**. The button is between **Listen** and the progress indicator, highlighted while the ruler is on. Turn it off again.

- [ ] `once` Open `sample-comic.cbz` and run **Toggle reading ruler**. A notice says it isn't available for this book.

---
## Jumping and coming back

- [ ] `each` Open the Navigator with **☰**. The **Contents** tab lists the book's chapters, and the current one is highlighted. Close the Navigator, turn pages into the next chapter, and open it again: the highlight has moved.

- [ ] `each` Open `omnibus.epub`, whose contents run well past one screen, and on the **Contents** tab select a chapter near the end. Turn a few pages, then open the Navigator again: the list opens scrolled so the highlighted chapter sits in the middle, without scrolling it yourself. Switch to the **Annotations** tab and back to **Contents**: the highlighted chapter is still in view.

- [ ] `once` Close and reopen `omnibus.epub`, which opens where you left off, and open the Navigator before turning a page: the chapter is already highlighted and in view.

- [ ] `each` In `omnibus.epub`, on the **Contents** tab, select the second entry, then turn back to the book's first page, the title page, which comes before the first contents entry. Open the Navigator: the first entry is highlighted, not the second.

- [ ] `desktop` Open the Navigator with **☰**, then press the down arrow: the keyboard lands on the highlighted chapter, not the first row, and the list stays where it is.

- [ ] `each` Select a chapter on the **Contents** tab. The book goes there and the Navigator closes. A **←** back button appears at the top right of the page.

- [ ] `each` Select **←**. The book returns to where you were before the jump, and a **→** forward button appears. Select **→**: back to the chapter. Turn a few pages normally: no new back step is added.

- [ ] `each` Select **←** again, so **→** shows, and turn a few pages: **→** is still there, and selecting it goes back to the chapter. Select **←** once more and, on the **Contents** tab, select a different chapter. The book goes there and **→** disappears: a new jump replaces what was ahead.

- [ ] `each` Select three chapters in turn on the **Contents** tab, then select **←**: **←** and **→** both show at the top right of the page. Note where **←** sits and select it again: it has not moved. Keep selecting **←** until it disappears: **→** stays exactly where it was, and does not slide into the place **←** left.

- [ ] `once` **Go back** and **Go forward** from the command palette do the same as the two buttons.

- [ ] `android` With a book open and nothing over it, use Android's back gesture once. Obsidian handles it, not Orbis Reader, so note what happens. Whatever it does, the book is not left blank or frozen: if it closed, open it again and it is at the page you left. The gesture does not step back through the book's jumps the way **←** does.

- [ ] `each` Run **Go to location** from the command palette. A bar opens under the toolbar: **Go to:**, a field reading **e.g. 47 or 34%**, **Go**, and a line saying **Locations do not match standard page numbers. Navigation is approximate.** Enter `50%` and select **Go**: the book goes to about the middle and the bar closes.

- [ ] `once` Open **Go to location** again and enter a location number: the book goes there. Open it again and enter one larger than the book's total: the line under the field reads **Enter a location between 1 and N, or a percentage (0–100%)**, and the bar stays open. Enter `150%`: it reads **Enter a percentage between 0 and 100**.

- [ ] `desktop` In the **Go to location** bar, **Enter** goes and **Escape** closes the bar.

- [ ] `each` Select the progress indicator until it shows book locations (**📖 N / total**), and go to the first page of the book: it reads **📖 1**, never **📖 0**. Enter `60` in **Go to location**: the indicator reads **60** or less, never more. It names the location at the top of the page, and the page that opens is the one location 60 starts on, so the bigger the page — a large window, a small font — the more locations it holds and the further below 60 its top can be.

- [ ] `each` On that page, select a passage and give it a mark. In **Annotations**, its **loc.** is the indicator's number or a little more, never less. Bookmark the page: the bookmark's **loc.** is the indicator's number, or one less when the page opens partway through a sentence. **Reading stats** shows the same number on its **Location** row.

- [ ] `once` Select the progress indicator until it shows chapter locations (**📑**), and go to the first page of a chapter from **Contents**: it reads **1 /**. Go to the chapter's last page: the two numbers match, or nearly. **Reading stats** shows the same on its **Chapter location** row.

- [ ] `once` Open `parts-and-chapters.azw3` and keep the indicator on chapter locations (**📑**). From **Contents**, go to **CHAPTER II**: it reads **1 /**. Turn back one page, to the end of **CHAPTER I**: the two numbers match, or nearly, and never read **1 /** of the next chapter. Do the same in `annotation-workhorse.mobi`.

- [ ] `each` Open `footnotes.epub` and select a footnote marker in the text. A preview shows the note's text with a **Go** button, and the book does not move. Select **Go**: the book goes to the note, and **←** brings you back to the marker.

- [ ] `once` Open `endnotes.epub`, which keeps every chapter's notes in a **Notes** chapter at the back. In **Chapter One**, select the **2** after *Two notes in one paragraph*. A preview opens on *2. Note 1-2, the first of two in one paragraph.*, with **Go**, and the book stays in **Chapter One**. Select **Go**: the book goes to that note in **Notes**, and **←** brings you back.

- [ ] `once` Open `fb2-notes.fb2`, which keeps its notes in a notes section at the end, as FB2 books do. In **Chapter One**, select the note marker after *Two notes in one paragraph*: the preview opens on *Note 2, the first of two in one paragraph.*, and the book does not move.

- [ ] `once` Turn **Link preview** off in **Reading behavior**. Selecting a footnote marker now goes straight to the note. Turn it back on.

---
## Table of contents repair

- [ ] `each` Open `hidden-chapters.epub` and open the Navigator's **Contents** tab. It has one entry, **Start**. In a moment, above it is *This book's table of contents doesn't link to its chapters.* with a **Fix table of contents** button.

- [ ] `each` Turn a few pages and mark a passage. Select **Fix table of contents**. The dialog says *12 entries found. The original has 1. Clear any you don't want.* and lists **Part One**, **Part Two** and the ten chapters in them, from **Chapter 1. The Ferry** to **Chapter 10. The Far Bank**. All are selected, each with how far into the book it is.

- [ ] `each` Clear **Chapter 10. The Far Bank** and select **Fix**. The button changes to **Fixing…**, and the dialog closes when the new table of contents is ready. The book is at the same page. The **Contents** tab lists the two parts and nine chapters, with the current one highlighted, and **Restore original** after them, in small gray text.

- [ ] `phone` In the **Fix table of contents** dialog, the list fills the space between the title and the buttons. Scroll to its end: the count, **Select all** and **Clear** stay at the top, and **Cancel** and **Fix** stay at the bottom. Nothing touches the sides of the screen.

- [ ] `each` Select a chapter near the end. The book goes to its heading. On the **Annotations** tab, the passage you marked is under its chapter.

- [ ] `once` Close the book and open it again. The parts and chapters are still there. With sync set up, open it on another device: they show there too.

- [ ] `once` Open **Recordings and mixes** and add a recording. Each chapter is a track, named with its part, such as **Part One – Chapter 2. Low Water**. **Chapter 4** has two, since its text is in two files. Close the dialog without recording.

- [ ] `each` Select **Restore original**. The **Contents** tab has **Start** again, with the button above it. The passage is under **Start**.

- [ ] `once` Open `broken-contents.epub`, whose entries all go to the first page except **Acknowledgments**. Run **Fix table of contents…** from the command palette. The dialog lists seven chapters and **Acknowledgments**. It says that the original has 9, and *1 name in the original table of contents wasn't found.*

- [ ] `once` Select **Fix**, then open **Recordings and mixes** and add a recording. **Broken Contents** and **About the Author** show **not in contents** after their length and size. **Morning** has two tracks, **1 of 2** and **2 of 2**, since its text is in two files. No track is called **Manuscript Template**. Close the dialog without recording and restore the original.

- [ ] `once` Open `parts-and-chapters.epub`. The **Contents** tab has no line or button about fixing the table of contents. Run **Fix table of contents…** from the command palette. A notice says *This book's table of contents already links to its chapters.* and no dialog opens.

- [ ] `once` Open `long-chapter.epub`, which has a long stretch without an entry but no chapters to find. Wait a few seconds: the **Contents** tab has no line or button here either. Run **Fix table of contents…** from the command palette. It says *No chapters found.*

---
## The Navigator

Back in `annotation-workhorse.epub`.

- [ ] `each` Open the Navigator. It has six tabs, whose tooltips are **Table of contents**, **Search**, **Annotations — bookmarks, passage selections and notes**, **Recall list**, **Linked vault notes — notes that reference this book** and **Reading stats**.

- [ ] `each` The Navigator has no **×**. Select the page beside it: the Navigator closes. Open it again and select **☰** again: it closes too.

- [ ] `desktop` Open the Navigator and press **Escape**. It closes, and the keyboard is back on **☰**: **Enter** opens the Navigator again.

- [ ] `once` On a book read for only a few pages, **Reading stats** shows **Gathering data…** under **Reading speed**, with a count such as **(3 / 8 samples)**, and **—** for both rows of **Time remaining**. Keep reading at a normal speed: after eight pages the speed appears in words per minute and the times fill in, each starting with **~**.

- [ ] `once` Once the location index has built, **Reading stats** shows **Progress** with a **Location** row for the book and the chapter, and **Word counts** with **Book total**, **Book remaining** and the chapter's count.

---
## The progress indicator

- [ ] `each` Select the progress indicator in the middle of the toolbar repeatedly. It steps through book percent, chapter percent, book position, chapter position, book time remaining and chapter time remaining, then a blank stop, then book percent again. The book modes carry 📖 and the chapter modes 📑. In this book, which has no page numbers, the two position modes read like `📖 loc. 3 of 99`.

- [ ] `once` Before eight pages have been read, the two time modes show **—** rather than a time.

- [ ] `once` Leave the indicator on the blank stop, close the book and reopen it. It opens blank. Select it to bring it back.

- [ ] `once` In **Reading behavior → Reading progress indicator**, turn off every mode but one. The last one cannot be turned off, and says **The indicator needs at least one mode.** Selecting the indicator now steps between that mode and the blank stop. Turn the modes back on.

- [ ] `once` **Cycle reading progress display** from the command palette steps the indicator the same way.

---
## Page numbers

In `fixtures/page-numbers.epub`, which has the page numbers of a printed edition: roman front matter, pages 1 to 41 with no page 17, a chapter that starts partway down page 24, and an index on pages 40 and 41.

- [ ] `once` Open **Settings → Orbis Reader → Reading behavior**. **Page numbers** comes before **Reading progress indicator**, and opens with *Some books have the page numbers of their printed edition. Choose how Orbis Reader shows them. Books without page numbers show locations.* Set **On the toolbar** to **Off**: the modes stay. Set **In Focus mode** to **Off** too: the modes and the line above them are hidden, and **Page numbers** keeps both its rows. Set both back to **Center**.

- [ ] `each` Open `page-numbers.epub` and, on the **Contents** tab, select **Chapter Three: The Ferry Timetable**. With the indicator on book position, it reads `📖 p. 24 of 41`, and on chapter position `📑 p. 1 of 8`. On the **Stats** tab, **Page** reads **24 of 41** and **Chapter page** **1 of 8**.

- [ ] `each` On the **Contents** tab, each entry shows the page it begins on at the right: **Chapter One: The Pilot House** 1, **Chapter Three: The Ferry Timetable** 24, **Chapter Four: An Interval** 31, **Index** 40, **About This Edition** [42].

- [ ] `once` Set **Page numbers or locations** to **Both**. Selecting the indicator now steps through book position and chapter position as locations, then `📖 p. 24 of 41` and `📑 p. 1 of 8`, then on. Go to the cover: the page stops are left out, since the cover has no page.

- [ ] `once` Set it to **Locations**. The indicator reads `📖 loc. …`, the **Contents** tab shows no page numbers, and **Show page breaks in the text** is hidden. The **Stats** tab still shows **Page**. Set it back to **Page numbers**.

- [ ] `each` Run **Go to location**. A list before the field reads **Page**, and the line under it **Page numbers of the printed edition, from i to [42].** Type `XII` and select **Go**: the book goes to page xii, and the indicator shows **xii**, or **xi** when page xii begins partway down the screen. Type `p. 31`: page 31. Type `17`: **This book has no page 17. Its pages run from i to [42].** Choose **Location** in the list: the line reads **Locations do not match standard page numbers. Navigation is approximate.**

- [ ] `each` Turn on **Show page breaks in the text** and go to **Chapter One**. A small, muted `| p. 1 ›` sits before the chapter heading, and further on `| p. 2 ›` and `| p. 3 ›` mark where those pages begin, page 3 partway through a paragraph. Search for a word just after `| p. 3 ›`: the result shows the book's words, without the page number. Turn the setting off: the marks go.

- [ ] `once` In a note, write `[page 24](obsidian://orbis-nav?file=fixtures%2Fpage-numbers.epub&page=24)` and select the link in Reading view. The book opens on page 24, or on the screen where it begins.

- [ ] `once` Open `fixtures/broken-page-list.epub`, whose page list points nowhere. It shows locations, the **Contents** tab has no page numbers, and **Go to location** has no **Page** list.

---
## Looking at an image

- [ ] `each` Open `volumes.epub` and, on the **Contents** tab, select **A VIEW OF THE MARKET CROSS** under **VOL. III.** The page shows **PLATE 1**, a large cross, above **CHAPTER I.** Select it. It opens over the page, fitted to the reader, with **A view of the market cross** along the bottom.

- [ ] `mobile` Pinch to zoom in: the alt text hides, and the small print along the plate's bottom, **ZOOM IN TO READ THIS**, can be read. Drag to pan. Double-tap: back to fitted. Double-tap on a detail: it zooms to that spot.

- [ ] `each` With **PLATE 1** open, the **←** and **→** at the top right are hidden, and **Copy image** and **×** are clear. Press the right arrow: the page behind does not turn. Select a chapter in the Navigator: the image closes and the book goes to that chapter.

- [ ] `desktop` Scroll or pinch on the trackpad to zoom until **ZOOM IN TO READ THIS** along the plate's bottom can be read, and drag to pan. Double-click: back to fitted.

- [ ] `each` While zoomed in, a single tap or click goes back to fitted; at fitted, a single tap or click closes the viewer. **✕** closes it too, and so does **Escape** on the Mac.

- [ ] `once` Dim the book with the brightness slider in **Display style → Theme**, then open the image. The viewer is dimmed the same way, not a bright white. Set the brightness back.

- [ ] `each` With the plate open, select **Copy image**, to the left of **✕**. The viewer stays open and a notice says **Image copied to clipboard**. Close it, open a note and paste: the plate appears, at full brightness even with the book dimmed, and a `Pasted image` PNG is in the attachment folder.

- [ ] `mobile` Paste the same copy into another app, such as a messaging app: the plate arrives there too.

- [ ] `android` Copy an image in Chrome and paste it into a note: Chrome's image lands, not the plate copied before it.

---
## The toolbar and the More options menu

- [ ] `each` The toolbar shows, left to right: **Navigator**, **Search in book**, **Bookmark this location** and **Listen**; the progress indicator in the middle; then **Toggle note icons**, **Display style**, **Annotation marks** and **Focus mode**. **Auto-scroll**, **Reading ruler**, **Go to location** and **Scrolled mode** are off, so they are in the book's **More options** menu. On the Mac each name is the button's tooltip.

- [ ] `desktop` Press Shift+Tab from the book until a toolbar button has the keyboard. The left and right arrows move along the toolbar, wrapping at the ends, and **Home** and **End** go to its first and last buttons. No page turns. **Escape** puts the keyboard back on the book: the right arrow turns the page again.

- [ ] `desktop` With the keyboard on **Bookmark this location**, press **Enter**. The bookmark is added and the keyboard stays on the button; **Enter** again removes it. Now select the button with the mouse: the bookmark is added, and the right arrow turns the page straight away.

- [ ] `desktop` Open **Search in book** and the display style bar, then reach the toolbar from the keyboard. The down arrow moves row by row: the Display style tabs, the open tab's controls, then the search bar. The up arrow climbs back, landing on **Search in book** from the search bar and on **Display style** from the tabs.

- [ ] `once` In **Appearance → Toolbar**, turn off three buttons. They leave the toolbar at once, and the progress indicator stays centered with three buttons on its left and two on its right. The book's **More options** menu now lists those three, **Auto-scroll**, **Reading ruler**, **Go to location** and **Scrolled mode** first, in toolbar order, and each does what its button does. Turn them back on.

- [ ] `each` In **Appearance → Toolbar**, drag **Focus mode** to the top of the list by its handle. The preview at the top of the page has it first on the left, and so does the toolbar of an open book. Close the book and open it again: the order is the same. The other devices keep their own order. Put it back.

- [ ] `each` In **Appearance → Toolbar**, the preview has the same buttons as the toolbar of the book you last had open, in the same places. Its second line has the same buttons as the top of the book's **More options** menu. Scroll the page: the preview stays at the top, and no row shows above it or through it.

- [ ] `phone` In **Appearance → Toolbar**, move **Listen** to the top of the list. In the preview it joins the toolbar, and **Bookmark** drops to the second line. The book's toolbar is the same. Turn the phone sideways: the preview has more buttons. Turn it back and put **Listen** back.

- [ ] `phone` Quit Obsidian and open it on a note, with no book open. In **Appearance → Toolbar**, the preview has fewer buttons than the list, not all of them.

- [ ] `each` Turn off **Note icons** in **Appearance → Toolbar**. It is on the preview's second line, in a row under **In the More options menu** and in the book's **More options** menu. In **Appearance → Toolbar**, drag **Note icons** to the top of the list: it is first in the menu too. Drag it back. Turn its row off under **In the More options menu**: it leaves the preview and the menu. **Toggle note icons** still works from the command palette. Turn both back on.

- [ ] `each` In **Appearance → Toolbar**, with **On the toolbar** set to **Center**, the page's title, a sentence and **Preview** are above the preview. The list has a dashed line named **Middle**, with as many buttons that are on above it as below it, or one more. The line has no switch, arrows or handle. Drag a button from below the line to the top of the list: another button moves below the line, and the preview agrees. Drag it back. With **Left**, **Right** or **Off** the line and the text over the list are the same.

- [ ] `phone` In **Appearance → Toolbar**, turn on every button. The ones on the preview's second line say **Doesn't fit** under their names in the list, next to the **Middle** line, and no others do. Scroll the page: its title stays at the top. Turn off the ones that you turned on.

- [ ] `each` Under the list of buttons, select **Reading behavior**. That page opens. Set **On the toolbar** to **Left**: the indicator is at the left edge of the toolbar, and all the buttons are together at the right. **Right** is the other way around. Select the indicator through its modes: no button moves. **Off** hides it, and Focus mode still has one. Run **Toggle toolbar progress indicator**: it is back on the right. Set it to **Center**.

- [ ] `each` In **Reading behavior**, set **In Focus mode** to **Left** and start Focus mode. The indicator is at the bottom on the left, all of it in view. Select it through its modes. Run **Toggle focus mode progress indicator**: it goes. Again: it is back on the left. Run **Toggle toolbar progress indicator**: nothing on the page changes, and a notice says *Toolbar progress indicator: off*. Exit Focus mode: the toolbar has no indicator. Do the same with **Right**, then set both to **Center**.

- [ ] `phone` With **In Focus mode** set to **Left**, then **Right**, turn the phone sideways in Focus mode. The indicator is clear of the rounded corners and the camera.

- [ ] `once` Turn on **Go to location** in **Appearance → Toolbar**. Its button opens the Go to bar, and selecting it again closes the bar. Turn it off again.

- [ ] `phone` With Obsidian 1.16 or later, turn several pages in **Paged mode**, in portrait and in landscape. The last line of text ends above Obsidian's buttons at the bottom of the screen. In **Scrolled mode**, scroll to the end of a chapter. The last line is above the buttons too. Enter and exit Focus mode. The page is the same as before.

- [ ] `phone` In portrait, with the indicator on, the toolbar keeps three buttons on each side, or four on a wide phone in a short book, and the progress indicator overlaps none of them. With three, the ones next to the indicator, **Listen** and **Toggle note icons**, are in the **More options** menu instead. Turn the phone sideways: all eight come back.

- [ ] `phone` In **Appearance → Toolbar**, turn on **Auto-scroll** and **Go to location**, but not **Reading ruler** or **Scrolled mode**. In **Reading behavior**, set **On the toolbar** to **Off**. The ten buttons fit on a phone 384 px wide or more, and the preview has the same gap in the middle as the toolbar. Turn both buttons off again and set the indicator back to **Center**.

- [ ] `mobile` Open the Navigator on the **Contents** tab in a book with a long table of contents. Swipe up, then down past the top of the list, several times. The list scrolls and stops at the top, and Obsidian's command palette does not open. Swipe down on each of the other tabs: the palette does not open there either. A sideways swipe in the Navigator does not open a side panel. Close it and swipe down from the toolbar: the palette opens.

- [ ] `each` Open the book's **More options** menu, **⋯** on a computer or an iPhone and **⋮** on Android. The toolbar buttons that are off come first: **Auto-scroll**, **Reading ruler**, **Go to location** and **Scrolled mode**. The other Orbis Reader items come in five groups, separated by lines: **Show reading data**; the library's **Open title note** or **Catalog this book**, **Set reading status…** and **Rate this book…**; **Manage recordings and mixes…**; **Open notes**, **Generate notes…**, **Save annotations as PDF…** and **Reading record settings…**; then **Save as Markdown…** and **Save as PDF…**. The library group appears only when the Library is on.

- [ ] `once` On a book with no marks, **Save annotations as PDF…** is grayed out.

- [ ] `ipad` Open the book's **More options** menu, then select the page of the book. The menu closes, as it does over a note.

---
## Clean up

- [ ] `once` Put back anything turned off above: the toolbar buttons, **Turn pages with the keyboard**, **Link preview** and the progress modes. **Page numbers or locations** is **Page numbers**, and **Show page breaks in the text** is off. In **Display style → Layout**, **Mode** is **Paged mode** and the two-column button is off.

---
## Done

Note each failure with the step, the device and what happened instead. Change a step here when the behavior it describes changes on purpose.
