# Reading ruler

← [Design Docs](README.md)

In Scrolled mode the reading ruler keeps a band of 1, 3, 5, 7 or 9 lines clear and dims the rest of the page. The band
stays still and the text moves through it. The guide describes it in
[Reading a Book](../guide/reading-a-book.md#reading-ruler).

| File | What it holds |
|---|---|
| `src/reader/ReadingRuler.ts` | The two dimmed parts over the page, the toolbar button, and when the ruler is hidden |
| `src/reader/ruler-handle.ts` | The handle that moves it: a drag, and the arrow keys |
| `src/reader/ruler-place.ts` | Where the band goes and which lines it stops on. Arithmetic only |
| `src/ruler-settings.ts` | **Height**, **Dimming** and **Handle** on the Reading behavior page, and the names of their values, which the [commands](palette-commands.md) use too |

---

## What was decided

- **Scrolled mode only.** In Paged mode the text stays still, so the reader would have to move the band every few lines.
  With two columns it would also have to go from one to the other. That was put off after the handle was planned. The
  button and the command stay available there and give a notice that names the mode, as auto-scroll's do.
- **No on/off switch in settings.** It's a small feature. It's turned on in the book, by the ⋯ menu or a command. Its
  toolbar button is off by default. On stays on for the next book, on that device.
- **It doesn't depend on auto-scroll.** Either can be on without the other, and neither turns the other on.
- **It dims with the page's own color**, over the text, so a dimmed line fades into the page in every reader theme. The
  strengths are 0.4, 0.6 and 0.8.
- **Everything under it still works.** The two dimmed parts take no clicks, touches or wheel (`pointer-events: none`).
  The page arrows, the bars, the scrollbar and the **Next section** button are never dimmed.
- **It's hidden during search and listening.** While the search bar is open or audio plays, the reader looks at
  matches or a sentence anywhere on the page.

---

## Where the band goes

**It rests with its middle a third of the way down** the part of the page that nothing covers, until the reader moves
it. So most of what is in view is still to come.

**It takes up two thirds of the page at most** (`linesWithRoom`). A line on a phone has about five words, so a reader
there may want seven or nine. On its side, the same phone shows about seven, and with all of them clear the ruler would
seem to be off. It has as many as there is room for, and all of them again on a page that is tall enough.

**At the start and the end of a section it moves.** The text can't scroll far enough to bring the first and last lines
to it. So it starts on the first line and goes down half as far as the text goes up, until it's in its place. At the
end it does the same, down to the last line. In a section too short for that, it goes evenly from the first line to the
last.

**In a section that hardly scrolls there's no band.** It would cross the page with one turn of a wheel. The limit is
three pixels of the band's for one of the text's. Nothing is dimmed there, and a notice says that the ruler is on.

**Once the text is still, it moves a few pixels to have whole lines in it.** It takes the lines nearest to it, with half
of the blank between lines on each side. So it's taller around a heading, or across the blank between two paragraphs.
Lines further apart than twice its height, as around a picture, leave it where it was.

- **A line is found from the text's own boxes.** Those that overlap are one line, so a raised number belongs to its
  line, and a drop cap doesn't make a line of its own.
- **Only text near the band is measured**, from what foliate last reported as in view, so a long section costs no more
  than a short one.

**While the text moves nothing is measured.** The band keeps the few pixels it was moved by, or it would jump as the
text starts to go. Where it was taller than usual, it gets back to its height by a pixel for each of the text's. A new
section starts without either, as auto-scroll can move its text before it has been still.

---

## The handle

The reader drags it to move the band, and where it's dropped is where the band rests from then on
(`readingRulerPlace`, a share of the page's height). That is kept for each device, as the handle's side is.

- **Left, Right or Off** (`readingRulerHandle`), on the right by default. A phone is easier to use with a thumb on one
  side. Two handles would be one more thing on the page for no gain. Off leaves the band where it was put, so a reader
  can place it once and hide the handle.
- **On by default**, as nothing else shows that the ruler can be moved.
- **It's beside the text, in the strip that has the page arrow**, so it never covers a word, a link, the scrollbar or a
  note icon. Beside an arrow, the outer part of the strip is the arrow's and the inner part is the handle's.
  The handle is as wide as the strip, 50 px. With the note icons off, the scrollbar is right beside it.
- **It's as tall as the clear lines, up to three of them**, and 44 px at least. Beside nine lines it would
  take up a third of the edge of the page, and a thumb that swipes there would move the ruler by accident. The rest of
  the strip does nothing with a swipe: the text scrolls only from the text itself.
- **On the right on a computer too**, although the scrollbar is on that side. The two are about 11 px apart at the
  closest. Keeping the note icons' column with the icons off would make more room, but the text would wrap again each
  time the ruler is turned on or off.
- **Under the back and forward buttons**, which are at the top on the right (`--orbis-ruler-handle-top`).
- **The keyboard stays on the book after a drag.** The handle can have it with Tab, and then the up and down arrows move
  the band by a line.
- **A line that the edge of the page cuts off isn't one to stop on.** With the band a third of the way down there was
  never one near.

**Moved at the start or the end of a section, it stays where it was dropped**, although its own place there is on the
first or the last lines. The `gap` between the two closes as the text moves:

- Where its own place comes to it, the band waits there. That is how it is when it's put lower at the start.
- Otherwise it goes to its own place by a pixel more than usual for each of the text's. If it's put higher at the end,
  the last line would never come to it.
- The next time the text is at the start, the band is on the first line again.

---

## With auto-scroll

While the band moves too, a line takes longer to go through it than the speed says. So auto-scroll slows the text by
the band's share (`pace`), and lines go through at the speed set from the first to the last. The gap counts too
(`rateWithGap`).

At the end of a section only the band's own lines are left to read, not a whole screen. The time the screen stays on
and reading time goes on is worked out from those (`unread`). When the reader has moved the band up there, it's the
whole screen again.

---

## Laid out again

The ruler measures again when foliate reports a place, when the page or the bars over it change size, and when a
setting or the reading mode changes. When a section loads it hides until foliate reports the first place in it, as the
text isn't laid out before then.

**A new theme used to cut off the end of a section in Scrolled mode**, with or without the ruler. To apply it, the
reader sets Paged mode for one frame (`reloadAdjacentSections`). On the way back, foliate measured the section while its
frame was still as wide as all its pages, so the lines were longer and the section shorter. It measures again when the
text's size changes, and by then the text had the size it had before. Now the reader has foliate lay it out once more.
