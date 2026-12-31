# Auto-scroll

← [Design Docs](README.md)

In Scrolled mode the text can move up by itself while someone reads. A bar under the toolbar has **Play** and
**Pause**, a speed in words a minute between **−** and **+**, and **×**. The guide describes it in
[Reading a Book](../guide/reading-a-book.md#auto-scroll).

| File | What it holds |
|---|---|
| `src/reader/AutoScroll.ts` | The bar, the toolbar button, Space, taps and clicks on the page, and pausing |
| `src/reader/text-mover.ts` | `TextMover`, which scrolls on every frame from **Play** until something ends it |
| `src/reader/NextSectionButton.ts` | The **Next section** button after the last line, with or without auto-scroll |
| `src/reader/auto-scroll-speed.ts` | Words a minute into pixels, and the speeds offered |
| `src/reader/screen-lock.ts` | `ScreenLock`, which keeps the screen on. Listening uses it too |

---

## What was decided

- **Scrolled mode only.** A page in Paged mode has nothing to scroll. The button and the command stay available there
  and give a notice that names the mode, so a reader who looks for auto-scroll finds out what it needs.
- **Smooth, not a line at a time.** Both were tried, and smooth was easier to read.
- **It starts at 200 words a minute**, then at the speed last set on the device. Faster starts were tried and felt too
  fast. The reading speed that Orbis measures isn't used: paging quickly through a book raises it.
- **It opens paused**, so opening the bar never moves the text. Pausing never closes the bar.
- **A book can open with the bar**, with **Open with** set to **Auto-scroll bar**. It's paused there too, and the keyboard
  stays on the book, where Space plays. See [Read in Orbis Reader](read-in-orbis-reader.md#what-it-holds).
- **No on/off switch.** It's a small feature. Its toolbar button is off by default instead, which puts it in the ⋯ menu.
- **A tap pauses, and does nothing else.** Without that rule a reader who only wants the text to stop would open the
  link or the highlight under their finger. A drag moves the text, and it goes on once the finger lifts.
  A finger is placed on the screen, not in the section. The section goes with the finger, so a drag would look like a
  tap.
- **Space plays and pauses while the bar is open**, also with **Turn pages with the keyboard** off.
- **It pauses at the end of a section.** foliate shows one section at a time, so going on would replace the text while
  its last lines are still being read. A phone left on a table would also go through the whole book.
- **One press goes on.** **Next section** is under the text, and the bar's **Play** button becomes **Next section** too.
  Before, the button said **Pause** until there had been time to read the last screen, and then **Play** went on. Nothing
  showed that the section had ended, and a reader who was done early had to turn the page and then select **Play**.
- **The Next section button doesn't depend on auto-scroll.** In Scrolled mode nothing else shows where a section ends,
  and the **›** arrow can be hidden. With the auto-scroll bar closed it only goes to the next section.
- **The bar stays in Focus mode**, with room kept for it, as for the listening bar.
- **The screen stays on while the text moves.** Nobody touches it, so it would go dark within a minute or so.

---

## Moving the text

`TextMover` keeps the position the text should have and sets the paginator's scroll position on every frame. A late
frame moves the text no further than 100 ms would, so a pause in drawing never makes it leap.

**Speed.** Pixels to a word is the section's height, less its large pictures, over its words. A word counts as at most
half a line, or a title page would fly past. It's measured again when the section's height changes. Text written
without spaces between words counts two characters to a word. While the [reading ruler](reading-ruler.md) moves down the
page too, the text goes slower by its share.

**An iPhone scrolls by whole pixels only**, though its screen shows finer steps, and the text would go in jerks. The
part of a pixel left over is a `transform` on the renderer. Whether a device does this is found by setting half a
pixel and reading it back.

**Nothing about the page changes under a finger**, so the `transform` stays as it is until the text goes on. It used to
come off as soon as a finger moved the text. On an iPhone most swipes then moved the text a little, and by the log it
stopped before the finger lifted. The likely reason is that taking it off rebuilds the page's layers, and iOS drops the
drag.

**Anything else that scrolls the text goes first.** A drag and its glide, a wheel, a page key, a jump and foliate's own
scroll after a change of height all leave the text somewhere this didn't put it. It takes over that position once the
text has been still for a quarter of a second. After a finger lifts it waits 0.6 seconds, as the finger may be back for
another swipe. So none of them has to know about auto-scroll.

**The end of a section.** The text goes on until the **Next section** button is in view, and then it pauses. It has to
be there for 0.4 seconds first, as a section that has just opened can still get taller while its pictures load. A
whole screen is still to be read, and nobody touches the device meanwhile. So for the time that takes at the speed set,
the screen stays on and reading time goes on (`rest`). Another press, another section, closing the bar or anything over
the book ends that. For 0.7 seconds after it pauses, Space and the bar's button do nothing: that press was meant to
pause the text.

---

## The Next section button

It's in foliate's scroller, after the section's own element, and not in the section. It scrolls with the text, a swipe or
a wheel that starts on it works, and it can't be part of a place, a highlight, a search or an export. The section keeps
its height, which foliate measures the place by.

- **foliate has no opening for it.** Its scroller is in a closed shadow root and is found from the section's frame, two
  elements up. An end-to-end test fails if a foliate update changes that.
- **It's styled as a `::part`**, as `styles.css` doesn't reach into foliate's elements, nor do Obsidian's button styles.
- **foliate adds the next section after the button**, and the section takes a moment to load. A `MutationObserver` takes
  the button away first, or it would show at the top of the page.
- **It isn't there** in Paged mode, after the last section in the reading order, or in a book set in vertical lines,
  where the text goes on to the left. There the auto-scroll bar still has **Next section**.
- **It's out of the tab order**, as the page arrows are. The keys that turn the page go to the next section too.
- **The keyboard goes back to the book after a press**, or Space would press it again.

---

## The place, reading time and reading speed

foliate reports the place 250 ms after scrolling stops, and auto-scroll never stops. So every 3 seconds it asks foliate
for a page turn of a hundredth of a pixel (`renderer.next(0.01)`), which reports the place at once. On a Mac this took
4 to 7 ms on a section of 12,000 words, and no frame was late, also with the developer tools' processor slowdown at 6×.
It hasn't been measured on a phone.

- **foliate ignores other page turns for 100 ms after one that doesn't slide**, which would lose a page key or a jump.
  Whether the turn slid is read from the `animated` attribute when it ends, so the attribute is set for that moment.
- **Never within 2 px of the section's end**, where a page turn goes to the next section.
- **Going back** leads to where the text had got to. foliate only records that for its own reasons for a report, so
  `reported` does it.
- **A change of height** puts the text back at the place last reported, at most about 3 seconds of reading.
- **Saving.** `PlaceSaver` normally saves a second after the text stops. While auto-scroll plays it saves every 30
  seconds, since each save is a write that syncs, then a second after it pauses and when the book closes. When the app
  is put away it saves at once, since a phone may close it before the second is up.
- **Reading time** counts, by the rule for scrolling a little at a time. Each report also counts as the reader being
  there, or the idle cut-off would end the session on the last screen.
- **Reading speed** isn't measured while it plays: that would measure auto-scroll.

---

## What pauses it

| What | How it's noticed |
|---|---|
| **Pause**, Space, **Play or pause auto-scroll**, **×**, Escape, another bar, Paged mode | Directly |
| A tap or a click on the page | Heard on the section's window, before anything in its document, and on the book's element for the margins |
| Selected words | The selection, on every frame |
| The Navigator, a menu, a dialog or a note over the book, but not the command palette | Looked for four times a second |
| Another tab, or another window on a desktop | The rule that decides whether reading time counts, four times a second |
| The app put away | `visibilitychange`, as no frame is drawn then |
| The book closed | The view's `onunload`, or the screen would stay on |
| The end of the section | The text can't scroll any further |

A change of font or theme turns Scrolled mode off for one frame. The mover skips frames without it and doesn't pause.

**The text waits for the command palette, and then goes on.** The palette is a dialog over the book too, and it used to
pause the text as any other does. **Play or pause auto-scroll** run from there then always played, and a new speed left
the text paused. On a phone the palette slides away after a command is run, which took 0.4 seconds when measured, so
the command to play also paused itself. Obsidian's other searchable lists, such as **Switch reader theme**, look the
same and are waited for too. After a minute it pauses, since the screen stays on while it waits. The code that tells
them apart is in `src/reader/over-the-book.ts`.
