# Auto-scroll

← [Design Docs](README.md)

In Scrolled mode the text can move up by itself while someone reads. A bar under the toolbar has **Play** and
**Pause**, a speed in words a minute between **−** and **+**, and **×**. The guide describes it in
[Reading a Book](../guide/reading-a-book.md#auto-scroll).

| File | What it holds |
|---|---|
| `src/reader/AutoScroll.ts` | The bar, the toolbar button, Space, taps and clicks on the page, and pausing |
| `src/reader/text-mover.ts` | `TextMover`, which scrolls on every frame from **Play** until something ends it |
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
- **No on/off switch.** It's a small feature. Its toolbar button is off by default instead, which puts it in the ⋯ menu.
- **A tap pauses, and does nothing else.** Without that rule a reader who only wants the text to stop would open the
  link or the highlight under their finger. A drag moves the text, and it goes on once the finger lifts.
  A finger is placed on the screen, not in the section. The section goes with the finger, so a drag would look like a
  tap.
- **Space plays and pauses while the bar is open**, also with **Turn pages with the keyboard** off.
- **It pauses at the end of a section.** foliate shows one section at a time, so going on would replace the text while
  its last lines are still being read. **Play** goes on into the next.
- **The bar stays in Focus mode**, with room kept for it, as for the listening bar.
- **The screen stays on while the text moves.** Nobody touches it, so it would go dark within a minute or so.

---

## Moving the text

`TextMover` keeps the position the text should have and sets the paginator's scroll position on every frame. A late
frame moves the text no further than 100 ms would, so a pause in drawing never makes it leap.

**Speed.** Pixels to a word is the section's height, less its large pictures, over its words. A word counts as at most
half a line, or a title page would fly past. It's measured again when the section's height changes. Text written
without spaces between words counts two characters to a word.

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

**The last screen.** The text stops when its end is in view, with a whole screen still to read. The position goes on
past the end by one screen at the same speed, and then it pauses. Only after that does **Play** go to the next section.
Paused before, it goes on with what was left of the screen (`pastEnd`), or with all of it if the text was moved
meanwhile. In a window made shorter the end is no longer in view, so it scrolls on from there. A section that fits on one
screen gets its time too, except one without words, such as a cover: nothing would move for 15 seconds, so **Play** goes
to the next section at once. A picture that **Play** goes on to is shown for its time.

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
| **Pause**, Space, **×**, Escape, another bar, Paged mode | Directly |
| A tap or a click on the page | Heard on the section's window, before anything in its document, and on the book's element for the margins |
| Selected words | The selection, on every frame |
| The Navigator, a menu, a dialog or a note over the book | Looked for four times a second |
| Another tab, or another window on a desktop | The rule that decides whether reading time counts, four times a second |
| The app put away | `visibilitychange`, as no frame is drawn then |
| The end of the section | The position passes the last screen |

A change of font or theme turns Scrolled mode off for one frame. The mover skips frames without it and doesn't pause.
