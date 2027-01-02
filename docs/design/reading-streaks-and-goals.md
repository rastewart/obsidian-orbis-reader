# Reading streaks and goals

← [Design Docs](README.md) · [Reading Progress & Sync](reading-progress-system.md)

This design's status is in the [Roadmap](roadmap.md), and what is still undecided is in
[Open questions](#open-questions).

A record of when and how much a reader reads, and goals built on it. The first version has **minutes a day** across
every book, with a streak, and **finish a book by a date**. Later phases add more goals in time, chapters and books,
streaks of days and weeks read, rest days, a reading list to finish by a date, personal bests and a year in review.
The file format covers all of them from the start. Phase 13 simplifies the goals and the streaks before the first
release. See [Phase 13, goals and streaks simplified](#phase-13-goals-and-streaks-simplified).

Each device writes one small file per book, with an entry for each day. A rollup per device adds the books up, so a
view across every book reads a handful of files and not one per book.

---

## Why

*As a reader, I want to see how much I read each day and set a goal, so that I keep a habit and finish what I start.*

- **Nothing in Orbis covers days.** The Stats tab and the progress indicator describe the open book now, with its
  speed, time left and progress. The `.orbis` file keeps the last 15 speed samples and no dates.
- **Other readers have it.** Apple Books has a goal in minutes a day, a streak of days the goal was met and a goal in
  books a year. Kindle counts days and weeks in a row with any reading. Kobo and Moon+ show time per book.
  EzReader, an Obsidian plugin, counts active minutes and logs sessions, according to its README. None of them has a
  date by which to finish a book.
- **It is a capability, not an enhancement** in the terms of the
  [Feature Development Guide](feature-development-guide.md), because it needs three new nouns, a day, a session and
  a goal.
- **The format comes first.** Once readers have months of history, changing the files costs a migration. So this
  document settles them before any code, including the fields only later phases use.

---

## Decided with the reader

Settled 2026-12-13 to 2026-12-15, and changed in phase 13 on 2026-12-19.

- **One switch for the whole capability, off by default**, like the recall list and the Library.
- **It works without the Library.** Goals can be set and seen with the Library off. The Library widget and reading
  lists are extras for people who use both.
- **The first version** has minutes a day with a streak, a date to finish a book by with an end point the reader
  chooses, a notice when a goal is met and a way to remove a session.
- **Later phases** add these goals, each with its own streak, hit rate and notice. Phase 13 settled the set.
  - Reading time a day in minutes, a week in minutes or hours and a month in hours.
  - Chapters read a day, a week or a month, one goal at a time.
  - Books finished a week, a month or a year, one goal at a time.
  - A reading list to finish by a date, with the Library on.
- **Later phases also add** streaks of days and weeks read apart from any goal, rest days, personal bests and
  milestones, a year calendar, a year in review and a daily-note line.
- **No goals in pages, locations or words.** Printed page numbers exist only in some EPUBs and in no other format.
  Locations exist in every book, but a reader does not think in locations. Words are even across formats,
  but readers don't think in words either. Locations are used to measure, and words are shown as a statistic.
- **The idle cut-off is a setting on each device**, 2 minutes by default, from 30 seconds to 3 minutes in 15-second
  steps. It's per device because the time a screen takes depends on how much the screen holds. See [Time](#time).
- **Goals keep their history.** Changing a goal never changes whether a past day or week met it.
- **No guilt.** See [Tone](#tone).
- **The finish-by date, its end point and the dates a book was finished are stored in the book's `.orbis` file**, so
  they work for any book, with or without a Library record.
- **Listening counts toward the reading time goals and the streaks only when the reader turns it on.** Chapters and
  books count it always. History shows reading and listening apart.
- **A link followed and come back from does not count the pages skipped.** See
  [Locations read](#locations-read).
- **The per-book files are the source of truth.** Everything shown across books comes from the rollup, which is
  rebuilt from them.

### Phase 13, goals and streaks simplified

Settled 2026-12-19, before the first release, so no reader has goals to carry over.

The settings page had 13 goals in 4 groups. Listening goals sat beside reading ones, minutes a year were a unit no
reader uses, and a days-a-week goal was really a habit streak. Phase 13 keeps the goals a reader would set and moves
the habit into streaks of its own.

- **Tracking comes first.** Reading history tracks reading. Streaks are a report on that tracking, and goals are set
  on it. The view, the guide and the CHANGELOG present it in that order.
- **The settings page puts streaks first, then reading goals, then the tracking options.** The tracking options are
  defaults that most readers set once or never, so they go below what a reader comes to the page for. The streaks
  come first, as in the view, and take two rows, so they don't push the goals down.
- **The capability is named Reading streaks and goals**, changed 2026-12-20 from Reading history, which said what it
  keeps but not why a reader would turn it on. It also sat beside **Reading records** in Setup, a near synonym. The
  name is on the Setup item, the settings page, its switch and the guide's page, `reading-streaks-and-goals.md`. The
  view, its command and the Library widget keep **Reading history**, since each shows what was read. A book's
  reading data calls its fold **Reading sessions**, so that "Reading history" means only the view of all your
  reading, which the fold's first button opens. Like **Library dashboards**, the guide gives the name
  a singular verb: "Reading streaks and goals is off until you turn it on". "Track" stays the verb in the
  descriptions and the settings page's **Tracking options** group.
- **Goals are called reading goals** on the settings page and in the view, to match "Track your reading and set
  goals".
- **The descriptions say "Track your reading and set goals."** A streak is a report, so it isn't something a reader
  keeps, and listening is left out now that it counts only when the reader turns it on. The Setup item says "stay
  motivated" instead, since it starts with the name, which already says goals.

  | Where | Text |
  |---|---|
  | The settings page | Track your reading and set goals. |
  | The switch | Track your reading and set goals. Turning it off keeps your history. |
  | The Setup item | Enable reading streaks and goals to track your reading and stay motivated. |

- **Reading time goals are a day, a week and a month.** A day is in minutes, a week in minutes or hours and a month
  in hours, since a goal of 1,800 minutes means nothing at a glance. Minutes a year are dropped.
- **One chapters goal and one books goal**, each a number and a period. Chapters are a day, a week or a month.
  Books are a week, a month or a year, since books a year is the goal most readers know.
- **No listening goals.** One switch, **Count listening time**, off by default, sets whether listening counts toward
  the reading time goals and toward a day read. Most readers read, and listening is extra flexibility. Listening
  goals can come back if readers ask for them.
- **Streaks are apart from goals.** The daily streak counts the days in a row with a day read. The weekly streak
  counts the weeks in a row with a number of days read, 5 by default. Neither needs a goal.
- **Each goal keeps its own streak** of periods in a row met, so a reader who sets a goal can see whether they meet
  it steadily.
- **A hit rate beside each goal's streak**, such as *met 9 of the last 12 weeks*. A streak goes back to 0 after one
  miss, and the hit rate still shows a reader who mostly meets the goal.
- **Rest days protect streaks, never goals.** Rest weekdays are chosen in a **Daily streak rest days** dialog from
  the settings page, named for the streak they protect. A reader can also mark any day as a rest day, past, today or
  up to a year ahead, for a day off sick or a busy day coming, in a separate **Mark rest days** dialog. A week with
  rest days still needs its full weekly goal.
- **Days read a week and one missed day a week are dropped.** The weekly streak and marked rest days do both jobs.
- **No month or year streaks apart from goals.** A month or a year with some reading is almost always met. A monthly
  time goal or a books-a-year goal has its own streak.
- **No reminder.** Phase 11's reminder is dropped before the first release. A plugin runs only while Obsidian does, so
  it never reached a reader on a day they didn't open Obsidian, and a reader who opened Obsidian to read didn't need
  it. The Today mode, the view and the Library widget already show what's left. It can come back if readers ask.
- **Settings descriptions are one sentence.** The rules behind each setting are in the guide. The Streaks and Reading
  goals groups each open with a sentence that says what they're for.
- **The Today mode works without a goal**, since tracking comes first. It's in the cycle whenever reading history is
  on, and shows the minutes today, e.g. `⏱ 12 min today`. See [Where it shows](#where-it-shows).
- **Every rule is dated**, as goals are, so changing one never changes a past day's or week's result. The first day
  of the week is the exception, since a week can't change its first day partway through history.

---

## The switch and the settings

`historyEnabled`, `false` by default, beside `recallEnabled` and `libraryEnabled` in `src/settings.ts`. It travels
with the shared settings (`src/sync/shared-settings.ts`), as `recallEnabled` does, because whether a reader keeps a
history describes the reader and not the device.

- **It's turned on** on its own settings page, **Reading streaks and goals**, or from an item in Setup.
- **The page's groups**, below the switch and only while it's on, are these. Every setting is shared but the idle
  cut-off.
  - **Streaks.**
    - A sentence that says what the streaks are for, in a row with no control, since a group has a heading and no
      description.
    - **Daily streak rest days**, which shows the days chosen, e.g. *Saturday and Sunday* or *No rest days*, with
      **Choose**. It opens the **Daily streak rest days** dialog. See [Marking rest days](#marking-rest-days). First,
      since the daily streak comes first.
    - **Weekly streak minimum active days**, from **No weekly streak** to **7 days a week**, 5 by default.
    - **Mark rest days**, with **Choose**, which opens the **Mark rest days** dialog.
  - **Reading goals.**
    - A sentence that says what the goals are for, in a row of its own as for Streaks.
    - **Daily**, **Weekly** and **Monthly** reading time.
    - **Finished chapters** and **Finished books**. Each row draws a number and a period side by side, each with its
      own accessible name. The names say what counts, so neither row has a description.
    - **Minimum chapter length**, a list between those two, since it says what the chapters goal counts. 100 words by
      default.
    - **Notices for goals and milestones**, named for both since it has no description.
  - **Tracking options.**
    - **Count listening time** and **First day of the week**. The week's language default names its day, e.g.
      **Language default (Sunday)**, so a reader can see which day that is.
    - **Add reading time to the daily note**.
    - **Pause when idle**, the idle cut-off, last, as the one setting kept on each device. Its description says so,
      since no heading does.
- **The goals, the weekly streak, rest weekdays and the listening switch are part of the goals entry**, so each
  change dates a new entry. Marked rest days are kept apart, in a file per device. See
  [Rest days marked, per device](#rest-days-marked-per-device).
- **The choices** each row offers are these.

  | Row | Choices |
  |---|---|
  | Daily | 5, 10, 15, 20, 30 and 45 minutes, 1 hour, 1 h 30 min and 2 hours |
  | Weekly | 30 minutes, 1 hour, 1 h 30 min, 2, 3, 4, 5, 7, 10 and 14 hours |
  | Monthly | 2, 5, 10, 15, 20, 30, 40 and 50 hours |
  | Chapters | 1 to 6, 8 and 10 a day. 1 to 6, 8, 10, 12, 15, 20, 25 and 30 a week. 5, 10, 15, 20, 25, 30, 40, 50, 60, 80 and 100 a month |
  | Books | 1 to 5 a week. 1 to 6, 8, 10 and 12 a month. 5, 10, 12, 15, 20, 25, 30, 40, 50, 75 and 100 a year |

  Each row also offers **No goal**. Changing a row's period keeps its number when the new period offers it, or
  takes the nearest one that it does.
- **The idle cut-off is on the same page but kept on each device**, near the bottom, since most readers never change
  it. See [The idle cut-off](#the-idle-cut-off).
- **While it's off nothing is tracked or written**, and every surface is hidden. That includes the progress modes,
  the commands, the notices, the `.orbis` section, the history view, the Library widget kind and reading lists.
- **Turning it off keeps the files.** Turning it on again carries on from them.
- **Every check reads the one setting**, as the recall list's do.

---

## What counts as reading

### Time

Each open book keeps one clock. Every 15 seconds, and whenever the book closes or the page is hidden, the clock adds
the time since its last tick, if all of these held:

- **The book's pane is visible.** The document is not hidden. On a desktop the window has focus and the pane is the
  active one, so two books side by side never both count.
- **There was input within the idle cut-off**, 2 minutes unless the reader changed it. A page turn, a scroll, a tap,
  a key, a pointer move, a wheel or a change of selection counts, in the pane or in the book's own documents. Time
  after the cut-off is not added, so a phone left on the table stops counting 2 minutes after the last touch.

The rule is one pure function, so it can be tested without a clock:

```text
added = max(0, min(now, lastInput + cutoff) − lastTick)
```

A phone that suspends the plugin produces one long gap between ticks, and the same function caps it. **An input that
comes after the cut-off has lapsed ticks first**, so a phone woken and touched before its next tick doesn't count the
whole gap as one stretch with input in it.

**While text-to-speech is playing, the time is listening, not reading**, whether or not there is input. The two never
overlap. Listening goes on with the screen off, except on iPhone and iPad, where the audio pauses. Ticks may then be
slowed or held back, so a listening gap counts in full up to 5 minutes while the player was playing at both ends of
it. Listening has no input cut-off, so text-to-speech left playing keeps counting.
[Removing a session](#removing-a-session) is the remedy.

### The idle cut-off

- **A setting on each device**, `historyIdleCutoffSec`, beside the other device settings and not in the shared
  settings. A phone page holds a fraction of a desktop spread, so a reader may want 1 minute on the phone and 3 on a
  tablet.
- **120 seconds by default, from 30 to 180 in 15-second steps**, offered as a dropdown, which is easier on a phone
  than a slider. A value out of range or off a step, such as a hand-edited one, is moved to the nearest allowed value
  when read.
- **Why 3 minutes at most.** A session ends after 5 minutes with nothing counted. A longer cut-off would let one
  pause join two sessions.
- **Why 30 seconds at least.** Below that, ordinary reading of one page loses time.
- **A change counts from then on.** Past time can't be counted again, because input times aren't kept. Each session
  records the cut-off it was counted with, in `cutoffSec`, which explains why one device's minutes run higher than
  another's.
- **It doesn't touch listening**, which has its own rule, or the time a page must stay on screen for its locations to
  count. Those are separate measures.
- **Its description** reads *Time with no input before reading stops counting. Longer counts slow pages. Shorter
  leaves out pauses.*

### Days

A day is the device's local date when the time was counted. Time that crosses midnight is split at midnight between
the two days. A reader who travels across time zones gets each day as the device saw it, which is what a reader
expects to see.

**A day read** is a day with at least 1 minute of reading counted, or of reading and listening together on a day
when `countListening` is on. That's what the daily and weekly streaks count. The minute stops a glance at a book from
counting as a day. Statistics, such as the days read in a year in review, count reading and listening together
either way.

### Weeks, months and years

- **A week** starts on the day set on the settings page. The default is the first day of the week for Obsidian's
  language (`moment.localeData().firstDayOfWeek()`), and the reader can choose Sunday, Monday or Saturday instead.
- **A month and a year** are calendar months and years.
- **All of them are made of days**, so a period's total is the sum of its days, and changing the week's first day
  regroups the history without changing any file.

### Locations read

**The answer to following a link and coming back.** Orbis counts what was on screen long enough to read, not the
distance between two positions.

A screen page shows a run of locations, from the one at its top to the one at its bottom. When the reader leaves a
page, its locations count as read if the page was on screen for at least:

```text
max(2 s, words on the page × 60 / 2000)
```

The limit is 2,000 words a minute. It only has to tell reading from flicking through pages, which takes a second or
two a page. The 2 seconds stops a page with only a heading on it from counting the moment it appears.

- **Until 2026-12-21 it was 1,000**, the ceiling pace sampling uses (`computeWpmSample` in
  `src/reader/stats-math.ts`). A page is all or nothing, so a fast reader who left a 9-second page after 8 seconds
  lost all of it, with nothing to say so. Pace sampling keeps its own ceiling, since skimming would raise the
  reading speed.
- **It's not a setting.** A reader can't tell a page was missed, so they wouldn't know to change it. If testing still
  finds pages missed, the setting to add is the fastest reading speed to count, shared by every device.
- **A page put away counts then**, when the app goes into the background or another pane comes in front, if it was
  seen for long enough. It's written at once, since a phone may close the app without another word. It stays the page
  on screen, so its time goes on when it's seen again. Nothing is counted twice in a day, and on a later day the page
  needs its time again, so a glance at a page left open overnight counts nothing. The end of the book and the
  finish-by end point go by the page's whole time, as they wait for the page to be left.
- **The page on screen when the location index comes up** is given its locations and keeps its time. Pages turned
  before that, as a new book is indexed, don't count.

**Each location counts at most once a day per book.** So:

- **A link from loc. 12 to a footnote at loc. 80** counts the footnote's page, if it was read. Locations 13 to 79
  were never on screen and do not count.
- **Going back to loc. 12** counts nothing new, because loc. 12 was counted already today.
- **Flicking through pages to find a place** counts nothing, because no page stayed long enough.
- **The contents, Go to location, a mark, search and the slider** are the same as a link.
- **In Scrolled mode** the page is whatever is in view, and each pause in scrolling shows a new one. The time spent
  on the words still in view comes along to it, up to what the view before needed (`pageShown` in
  `src/history-recorder.ts`). So steady scrolling counts under the same 2,000 words a minute however short each
  scroll is, and a long pause doesn't pay for text skimmed after it. Until 2026-12-21 each scroll started the time
  again, and a book scrolled a few lines at a time counted nothing. Foliate reports no end for a scrolled view, so
  `src/reader/scrolled-end.ts` works it out.
- **Listening** counts text as it's spoken, on screen or not. See [Text heard](#text-heard).

A location partly on screen counts with the page where it starts. The next page does not count it again, because of
the once-a-day rule. The words on a page come from the location index (`locWordCounts` in
`src/reader/LocationIndex.ts`), so the measure is the same in every format, and is not affected by font size or window
width.

Locations measure the reader's progress, feed the finish-by pace and tell when an end point or a chapter is reached.
They are never a goal, and they are shown only in the book's own history, as words read.

### Text heard

Pages don't turn behind the full-screen audio player, with another pane in front or with the screen off, so until
2026-12-22 a chapter heard that way never counted, though its listening time did. Now the text counts as it's spoken
(`src/listened-text.ts`). The player already reports each sentence as it starts, to save the listening position.

- **A sentence is heard if it played for about half its length or more**, at up to 30 characters a second times the
  listening speed. Voices speak about 15. Time paused is left out, so a sentence skipped or passed while scrubbing
  doesn't count. It's judged as the next one starts, and as playback stops.
- **A location counts once half of its text is heard**, at most once a day, as for a page. So one sentence heard
  between skips counts nothing. Half allows for text the voice leaves out. Where chapters meet inside a location, half
  of one chapter's part is enough, or a chapter's first and last lines could never count.
- **A chapter's end is reached when its last sentence is heard**, and so are the finish-by end point and the end of
  the book. With the window hidden, those last two wait until it shows, since their notice would go unseen.
- **Pages on screen count too, by their own rule.** Nothing counts twice, as a location counts once a day.
- **Each sentence heard adds the time so far**, as a timer held back in the background would lose it past 5 minutes.
- **Listening left playing counts chapters**, as it counts time. Removing the session takes both out.
- **Text spoken before the location index is up doesn't count**, as pages turned then don't.

### Chapters read

For the chapters-a-day goal.

- **A chapter is a contents entry with no entries under it**, of at least the **Minimum chapter length**. A part that
  holds chapters is not one, whatever the setting.
  - **The reader sets the minimum**, since 2026-12-25: any length, or 100, 250, 500, 1,000, 2,000 or 3,000 words. It
    was a fixed 500, which left out short chapters with nothing to say why. Telling a short chapter from a dedication
    by publisher labels or by its place in the book works only for some books, and can't be explained in a sentence.
  - **100 words by default** leaves out bare headings and most dedications, and keeps a one-page chapter. Counting a
    copyright page is a smaller fault than not counting a chapter that was read.
  - **Any length** takes a heading alone, such as *PART II*, but not an entry with no words.
  - **A change applies from then on.** What counted stays. Ends are kept only for what was a chapter at the time, so
    lowering the minimum counts nothing read before. The page on screen at the change still counts.
  - **Marking ignores it.** The command and the dialog take any entry with none under it.
- **A chapter is measured by its characters**, each section's words spread evenly over them, since a location of about
  250 words is too coarse. The open book has the characters its entries start at. The `.orbis` view works them out from
  the entry's section and its anchor's offset (`closedSpans`), so no book is measured again. A MOBI's or an AZW3's
  kept entries don't say their section, so theirs come from a share of the bytes, which is close.
- **A short chapter goes by the text read, not by locations** (`src/short-chapters.ts`). Short means no whole location is
  inside it, so under about 500 words. A location counts whole, so the one before it being read would count it too. Its
  end is reached once its last words were shown and 80% of its words were on pages read, or heard, since the book
  opened. That text isn't kept in the files, so a short chapter read in two sittings doesn't count. It's forgotten once
  the end is reached, or in a book left open a glance at the end would count the chapter again a week later.
- **A chapter counts once at least 80% of its words were counted and its end was reached**, both in the last 30 days,
  in either order and on any device. So reading a chapter over two days counts it on the second, reading its end first
  counts it once the rest is read, and jumping to its last page counts nothing.
  - **Until 2026-12-21 it was checked only as the last page was left, over 7 days.** A chapter whose end was read
    first, or on a device that hadn't synced, never counted, nor did a long one read over more than a week.
  - **The end is reached after half a second with it on screen**, whatever the words on the page. The 80% says the
    chapter was read, and one last page turned quickly shouldn't lose it. It was 2 seconds until 2026-12-25, which a
    phone's last page of a few words didn't get. The half second leaves out a section still loading. In Scrolled mode
    the time runs from when the end comes into view, or it would be reached the moment its line showed.
  - **An end reached is kept in the session**, in `ends`, so the rest can be read another day or on another device.
  - **It's checked at each page left, and when the book opens**, which is when reading synced from another device is
    seen. Nothing is checked until every device's history is read, or a chapter could count twice.
- **The end is found by characters, not locations** (`src/reader/text-end.ts`), since 2026-12-21. A location is
  about 250 words, so the last one can start a page or two before the text ends, and the closing lines can be in the
  next chapter's first location. The goal's notice then showed with a page still to read.
  - **Only the text up to the end needs its time**, so closing the book on a chapter's last lines counts it, even
    when the next chapter fills the rest of the page.
  - **Text the book hides isn't waited for**, such as pop-up notes after a chapter. The section's last page holds
    its end, and so does a page less than a location short of the end when the next page is past it.
  - **The finish-by end point and the end of the book** are found the same way, but the text up to them needs its
    reading time, not half a second. No 80% stands behind them, so a jump to the last page would reach them. They also
    wait for the page to be left, not put away, since their notice would go unseen. Where the book's characters aren't
    known, the last location is what's left to go by.
- **A chapter counted doesn't count again for 7 days.** After that it counts again only from what was read since it
  counted, some of it once the 7 days were over. Otherwise the 30 days would count last week's chapter again the next
  time the book opened.
- **Mark chapter as read**, a command, counts the contents entry the page is in, today, whatever was read of it. It's
  for what no rule can see, such as one below the minimum, notes skipped at the end or a chapter read in print.
  - **A mark is an entry of its own in the history file**, with `marked`, the chapter and no time or words. So taking
    it off is removing that entry, through `historyRemoved`, which works on every device and from the reading data too.
  - **Running it again takes the mark off**, within the 7 days. One that counted by itself in them is left, and the
    notice says so, since that count is part of a session with time in it.
  - **A chapter marked and then read doesn't count twice.** With the mark taken off, it counts by itself if it was
    read.
  - **From the reading data, several at once and for any day up to today**, in the Mark as finished dialog. See
    [Marking from the reading data](#marking-from-the-reading-data).
- **A book with no contents has no chapters**, so it adds nothing to the goal. Its time still counts.
- **A chapter runs from the location its entry starts in to the one before the next entry starts**, or to the end
  of the book, as the finish-by end point does. The next entry is the next in reading order
  that starts at or after this one, so an entry pointing back, such as the contents listed again at the end, ends
  nothing. An entry that can't be placed is passed over.
- **Every device's history of the book is read when it opens**, for the locations counted in the last 30 days and
  the chapters and ends in them. Sessions the reader removed are left out, so a removed session's chapters can count
  again. What other devices read while the book is open isn't seen until it opens again.
- **A chapter counted goes in the session at that moment**, by its `href`, and the session is written at once, so
  the goal's notice needn't wait for the next minute's write. A session can hold a chapter and nothing else.
- **The `.orbis` view shows the chapters read** on the book, and on each session.

---

## The files

### Per book and device, the source of truth

```text
<book-folder>/!orbis-data/<book>.history.<deviceId>.json
```

Beside the location file, named through `sidecarStem` (`src/sidecar-names.ts`). Each device writes only its own file,
so a sync never has two devices writing one file. That's the same rule as the location, marks and recall files
([Multi-device sync](multi-device-sync.md)).

```json
{
  "version": 1,
  "deviceId": "abc123xyz789",
  "deviceName": "iPhone",
  "days": {
    "2026-12-13": {
      "sessions": [
        {
          "start": 1765650000000,
          "end": 1765651200000,
          "lastInput": 1765651190000,
          "cutoffSec": 120,
          "readSec": 960,
          "listenSec": 0,
          "words": 3300,
          "locs": [12, 13, 14],
          "chapters": ["Text/chapter03.xhtml"]
        },
        {
          "start": 1765660000000,
          "end": 1765660600000,
          "lastInput": 1765660300000,
          "cutoffSec": 120,
          "readSec": 300,
          "listenSec": 300,
          "words": 800,
          "locs": [80],
          "chapters": []
        }
      ]
    }
  }
}
```

| Field | Meaning |
|---|---|
| `sessions` | Each stretch of reading that day. A session ends after 5 minutes with nothing counted, or when the book closes. Time that crosses midnight starts a new session on the new day |
| `start`, `end` | When the session's first and last time was counted, in milliseconds |
| `lastInput` | The session's last input. Listening long after it is shown for the reader to check |
| `cutoffSec` | The idle cut-off the session was counted with |
| `readSec`, `listenSec` | Time counted in the session, in whole seconds |
| `words` | Words in the locations the session counted |
| `locs` | The locations the session counted, sorted. A location is in one session a day at most |
| `chapters` | The chapters the session finished, by their contents entry's `href` |
| `ends` | The chapters whose end was reached in the session, whether or not they counted. Left out when there are none |
| `marked` | `true` on an entry made by marking a chapter as read, which has one chapter and no time. Left out otherwise |

- **A day's totals are the sums of its sessions**, and its locations are theirs together. Nothing is stored twice,
  so removing a session can't leave a total wrong.
- **Written every 60 seconds of counted time**, when the page is hidden, at midnight and when the book closes. Never
  on every page turn.
- **Days are kept.** A day is a few hundred bytes, so ten years of daily reading in one book is about a megabyte at
  most.
- **Rename and delete** carry the file with the book's other sidecars, through `sidecarSuffix`.
- **A file with a newer version than this copy of Orbis knows** is read for what it can use and never written, so an
  older copy can't drop what a newer one added.

### In the book's `.orbis` file

Written through `writeOrbisFile` (`src/progress.ts`). Each field is about the book and not a device, and works with
no Library record.

```json
{
  "finishBy": "2027-01-31",
  "finishAt": { "href": "Text/chapter10.xhtml", "label": "Chapter 10" },
  "finishReached": "2027-01-28",
  "finishSet": "2027-01-02",
  "finished": ["2026-03-02", "2026-12-13"],
  "historyRemoved": ["abc123xyz789@1765660000000"]
}
```

| Field | Meaning | Used from |
|---|---|---|
| `finishBy` | The date by which to finish. Missing means no goal | Phase 4 |
| `finishAt` | The contents entry whose end the goal runs through. Missing means the end of the book | Phase 4 |
| `finishReached` | The date the end point was reached. Setting a new date or end point takes it out | Phase 4 |
| `finishSet` | The date the goal was last saved, which on track is judged from. Missing on a goal saved before it was kept | 0.1.12 |
| `historyRemoved` | Sessions the reader removed, as `deviceId@start` | Phase 4 |
| `finished` | The dates the book was finished, one for each time through | Phase 8 |

The `.orbis` file is written by every device, and the later write wins, as for its other fields. These change
rarely, so two devices changing them at once is unlikely.

`finishAt` names a contents entry by its `href`, which stays the same when the location index is rebuilt. The label
is kept for showing. A book with no contents has only the end of the book.

### Goals and the other settings, in the shared settings

```json
{
  "historyGoals": [
    {
      "from": "2026-12-19",
      "minutes": { "day": 30, "week": 0, "month": 0 },
      "chapters": { "day": 0, "week": 3, "month": 0 },
      "books": { "week": 0, "month": 0, "year": 12 },
      "weekStreakDays": 5,
      "restDays": ["saturday", "sunday"],
      "countListening": false
    }
  ],
  "historyWeekStart": "locale",
  "historyGoalNotices": true,
  "historyChapterMinWords": 100,
  "historyDailyNote": false
}
```

| Field | Counts or keeps | Used from |
|---|---|---|
| `minutes` | Reading time in minutes, with listening while `countListening` is on | Phase 3 for a day, phase 7 for the rest |
| `chapters` | Chapters read in the period, read or listened to | Phase 9 for a day, phase 13 for the rest |
| `books` | Books finished in the period | Phase 8 |
| `weekStreakDays` | The days read a week that keep the weekly streak. 0 is no weekly streak | Phase 13 |
| `restDays` | Rest weekdays by name, e.g. `["saturday", "sunday"]` | Phase 7 |
| `countListening` | Whether listening counts toward `minutes` and a day read | Phase 13 |

- **0 means no goal.**
- **At most one chapters goal and one books goal are set.** The settings row writes its number to the period chosen
  and 0 to the others. The shape stays one number per period, so a goal's path, such as `chapters.week`, names its
  streak and its notice as before. It also leaves room for two goals of a kind at once, if readers ask, with no new
  shape.
- **An entry with more than one set**, which only one from before phase 13 can have, shows the shortest period set in
  its row. The next change keeps only that one.
- **Each entry holds every goal and rule from its date** until the next entry. Changing one adds an entry dated
  today, or replaces today's.
- **A period is judged by the entry in force on its last day**, or today for the period still going. So lowering the
  daily goal today judges today by the new goal, and yesterday keeps the old one. Raising the weekly goal on a
  Wednesday raises it for the whole week. The weekly streak's days are judged the same way.
- **A missing `weekStreakDays` is 5, and a missing `countListening` is false**, so an entry from before phase 13
  reads as the defaults. Its `minutes.year`, `listening`, `days` and `missesPerWeek` are ignored, and dropped at the
  next write. No release had them.
- **Entries are never trimmed.** A reader changes goals a few times a year at most.
- **`historyWeekStart`** is `locale`, `sunday`, `monday` or `saturday`.
- **`historyGoalNotices`** turns the goal and milestone notices off for a reader who'd rather not have them.
- **`historyChapterMinWords`** is the fewest words a chapter has, one of the list's choices, and 0 for any. Anything
  else reads as 100 (`settleChapterMin`).
- **`historyDailyNote`** turns the daily-note line on. See [The daily-note line](#the-daily-note-line).

A reading list's goal is stored with its Library collection, not here. See [Reading lists](#reading-lists).

### Rest days marked, per device

One file per device, `orbis-rest-days.<deviceId>.json`, in the vault-level data folder beside the rollups. Each
device writes only its own, so syncing never conflicts.

```json
{
  "version": 1,
  "deviceId": "abc123xyz789",
  "days": {
    "2026-12-24": { "rest": true, "at": 1766534400000 },
    "2026-12-02": { "rest": false, "at": 1766448000000 }
  }
}
```

- **Each date keeps this device's last change**, marked (`true`) or unmarked (`false`), with when it was made.
- **The newest change for a date across every device wins.** So a day marked on the phone and unmarked later on the
  laptop is unmarked, though neither device writes the other's file. A clock that is minutes wrong matters only for
  two changes to one date minutes apart.
- **Any date can be marked**, from the past up to a year ahead. A day with no history, such as one with reading
  history off, can be marked too.
- **With multi-device use off** (`multiDeviceEnabled()`), only this device's file is read, as with the rollups.
- **It isn't derived**, unlike the rollup, so it's never rebuilt. Losing it loses only the marks.
- **Entries are never trimmed.** A reader marks a few days a year.

### Across books, the rollup

```text
<sync folder>/orbis-history.<deviceId>.json
```

One per device, in the vault-level folder that already holds Orbis's shared files. That's `!orbis-data/sync` unless
the reader set another (`syncFolderOf` in `src/sync/paths.ts`).

```json
{
  "version": 1,
  "deviceId": "abc123xyz789",
  "deviceName": "iPhone",
  "built": 1765651800000,
  "days": {
    "2026-12-13": {
      "readSec": 1560,
      "listenSec": 300,
      "words": 5200,
      "chapters": 1,
      "books": { "Books/sample.epub": { "readSec": 1260, "listenSec": 300, "words": 4100, "chapters": 1 } }
    }
  },
  "books": {
    "Books/sample.epub": {
      "title": "Sample Book",
      "readSec": 9800,
      "listenSec": 1200,
      "words": 61000,
      "lastRead": "2026-12-13",
      "orbis": { "mtime": 1765651700000, "finishBy": "2027-01-31", "removed": ["abc123xyz789@1765660000000"] }
    }
  }
}
```

- **Derived, never edited.** The write that updates a book's file updates the rollup in the same step.
- **Rebuilt when it can't be trusted.** On load, if it is missing, unreadable or older than this device's newest
  history file (from the mtimes in `vault.getFiles()`, with no file reads), it is rebuilt from this device's history
  files. A per-book file always wins.
- **Removed sessions are left out** when it's built, from each book's `historyRemoved`.
- **Each device builds only its own.** Totals across devices add up every device's rollup by date. With multi-device
  use off (`multiDeviceEnabled()` in `src/multi-device.ts`) only this device's is read. Turning it on or off reads
  the rollups again (`onMultiDeviceChange`).
- **Keyed by the book's vault path.** The rename handler moves the key, and the delete handler removes it.
- **`orbis` is a copy** of the book's `.orbis` fields that a view across books needs, with that file's mtime:
  `finishBy`, `finishReached` and, from phase 8, `finished`. `removed` holds this device's removed sessions, the ones
  its rollup leaves out. A view never reads every `.orbis` file to count books.
- **The copy is kept current** by the hub (`src/history-hub.ts`). When a book's `.orbis` changes, here or by sync, the
  hub reads it a second later and rebuilds the book's entry if the copy no longer says the same. Once a session, it
  does the same for each book whose `.orbis` is newer than its copy, which covers a change synced in while Obsidian
  was closed. A copy that still says the same is not written, so a `.orbis` saved for a reading pace costs one read.
- **Across devices the newest copy wins**, by its mtime, so a goal set on one device shows on every device as soon as
  any device has copied it.
- **Everything shown across books comes from it**, including bests, milestones and the year in review, so none of
  them reads a per-book file.

---

## What's worked out

### Totals and goals

- **A period's total** comes from the rollups, plus the open books' time not yet written, across every book and
  device. Minutes are reading, plus listening on the days `countListening` is on.
- **The rollups are read once**, when the switch goes on or Obsidian starts, and again only when one changes in the
  vault (`src/history-hub.ts`). The time not yet written, a minute at most, comes from each open book's recorder, and
  is shown as reading until it's written.
- **A period meets its goal** when its total reaches the goal in force on its last day.
- **Chapters in a period** are the chapters finished in it, across every book and device. The pages that
  text-to-speech turns count, whatever `countListening` is.
- **Books finished in a period** are the books with a `finished` date in it. A book finished twice in a year counts
  twice.

### Streaks

**The daily streak** is the days in a row with a day read, apart from any goal.

- **A rest day that isn't a day read is passed over.** It neither adds nor breaks. A rest day that is a day read
  adds.
- **A rest day is a rest weekday** of the entry in force that day, **or a marked day**. See
  [Rest days marked, per device](#rest-days-marked-per-device).
- **Today doesn't break it** until today ends.

**The weekly streak** is the weeks in a row with at least `weekStreakDays` days read, apart from any goal.

- **A week short of the number that its marked rest days make up for is passed over.** It neither adds nor breaks, so
  a sick day or a week away keeps the streak and never raises it, as with the daily streak. A marked day that was read
  is a day read. Until 2026-12-25 a marked day counted as one read, so 5 marked days added a week with no reading, and
  4 days read with 2 marked showed as *6 of 5 days*.
- **Rest weekdays don't count toward it.** A reader who never reads at weekends and keeps 5 days a week means the 5
  weekdays.
- **A week is judged by the entry in force on its last day**, as a goal is. With `weekStreakDays` at 0 there is no
  weekly streak.
- **The week still going doesn't break it** until the week ends. The view shows its days so far, e.g.
  `6 weeks · 3 of 5 days this week`. These are days read only. Past the number it shows them alone, e.g. *6 days this
  week*.

**Each goal has its own streak**, the periods in a row that met it, such as the days in a row for a daily goal or the
weeks in a row for a weekly one.

- **Only periods with the goal in force count.** A period without it ends the streak, so a goal set today starts at
  0, and a goal stopped and set again starts over. The daily and weekly streaks already show the reading before it.
- **For a daily goal, a rest day that misses the goal is passed over**, and one that meets it adds, as for the daily
  streak.
- **For a weekly, monthly or yearly goal, rest days change nothing.** A 5-hour weekly goal still needs 5 hours in a
  week with sick days. The guide says so plainly.
- **The period still going doesn't break it.** Until it's met, the streak is counted to the period before.

**The hit rate** is beside each goal's streak, e.g. *met 9 of the last 12 weeks*.

| Goal | Looks back over |
|---|---|
| Daily | The last 30 days |
| Weekly | The last 12 weeks |
| Monthly | The last 12 months |
| Yearly | The last 5 years |

- **Only periods with the goal in force count**, so a goal set a month ago shows *met 3 of 4 weeks*.
- **The period still going isn't counted** until it ends. No hit rate shows until two periods have counted, since
  *1 of the last 1 day* only repeats the streak.
- **For a daily goal, a rest day that misses is left out**, neither met nor missed. One that meets counts as met.

**Streaks and hit rates are worked out from the days and the dated entries**, never stored, so they need no field of
their own. A goal's longest streak is shown beside the current one when it's longer. The longest daily and weekly
streaks are in the bests alone. Until 2026-12-26 they were beside the current ones too, which crowded a phone's row.

- **Changing a rule leaves past results alone**, because every rule is dated.
- **Three things change past results by design.** These are marking a rest day, removing a session and marking a
  book finished on a past date.
- **Changing the first day of the week regroups every week**, as it always has.

### Finish by

```text
minutes a day = words left ÷ effective words a minute ÷ days left
```

- **Words left** are the words in the locations after the current one, up to the end point, from the location index.
- **The end point** is the end of the contents entry in `finishAt`, which is where the next entry starts. Without
  one, it's the end of the book, which takes in the index, notes and bibliography and makes the minutes a day too
  high. Kindle's time left has the same fault. Choosing the last chapter as the end point fixes it, and also covers a
  reader who means to read only part of a book.
- **Effective words a minute** is `effectiveWpm()` (`src/reader/ReadingStats.ts`). It's measured on this book and
  needs 8 pace samples (`WPM_MIN_SAMPLES` in `src/reader/stats-math.ts`), a few minutes of reading.
- **Days left** count today and the finish-by day.
- **On track** compares that with the average minutes a day spent on this book since the goal was saved
  (`finishSet`), over the last 7 days at most, days without reading included. At or above it is on track. A goal
  saved before `finishSet` was kept is judged from the book's first session instead. Changed 2026-12-20: the average
  was always over 7 days, so a goal set today, with its minutes read, showed **Behind** for most of a week, the days
  before it counting as 0. Saving the dialog starts the goal again, so it starts the average again too.
- **Reaching the end point**, meaning the page its text ends on is read ([Chapters read](#chapters-read)), meets the goal.
  The reader writes today's date to `finishReached` once, and shows a notice, **Finish-by goal reached**, unless goal
  notices are off. A page counted earlier the same day counts here too. Marking the book finished meets it from
  phase 8.
- **A new date or end point starts the goal again**, so a goal reached before is no longer reached.
- **Past the date** shows as such, with the words that were left. The reader clears the date or sets a new one.

**Before the pace is known**, there is no number to show, and a guess would mislead. So the goal shows the date and
the state the Stats tab already uses for speed.

- The reading history view's **Finish by** section reads `Finish by Jan 31 · Gathering data…`.
- The `.orbis` view's **Finish by** row shows the date and **Gathering data…** with the samples so far, e.g.
  `3 / 8`, and the words left under them.
- **The `.orbis` view works without the book open**, so its words left are an estimate from the book's location cache.
  The position is the latest any device saved, as a share of the locations, and the end is where the next contents
  entry starts. The reader's own figures are exact. A book never opened since its cache was built has no estimate,
  and the view shows the date alone.
- On track and behind are not shown until then.
- Each book has its own samples, so a new book starts here again, even for a reader with months of history. Pace from
  other books could fill the gap (words read ÷ time, from the history files), but pace differs from book to book. See
  [Later](#later).

### Finished books

Reaching the last page doesn't mark a book finished, because most readers never read the index, and a jump to the
end is not finishing.

- **When the end point is reached**, a notice offers **Mark as finished**. The end point is the end of the book
  unless a finish-by goal set another. With a finish-by goal just reached, the one notice says both.
- **The offer comes once each time the book is opened**, and not at all when the book was marked finished today. It
  stays 20 seconds, longer than a plain notice, since it asks something. It shows whether or not goal notices are on,
  because it's an offer, not news of a goal. The finish-by line in it follows the goal notices.
- **In Pocket mode the notice waits until the controls are unlocked**, since a touch on it does nothing while they are
  locked. It marks the day the end was read, which can be the day before.
- **The command Mark this book finished** does the same at any time, for a reader who stops before the back matter.
  So does **Mark as finished** in the book's ⋯ menu while the Library is off, and in the `.orbis` view with a date.
  With the Library on, the menu leaves it to **Set reading status… → Read**, which does the same, so it has one item for
  one thing. The command and the `.orbis` view keep it either way, since the Library may be off on another device.
- **Each mark adds a date to `finished`**, today's unless another was chosen. Reading a book again and finishing it
  adds another date. A date is added once, so marking a book twice in a day does nothing the second time.
- **Marking a book finished reaches its finish-by goal** when the goal isn't reached yet.
- **The `.orbis` view's Finished row lists the dates**, each with an × that removes it after asking. Removing a date
  doesn't change the Library.
- **With the Library on and a record for the book**, marking it finished sets `reading_status` to `read` and
  `date_read`, through `setReadingStatus` (`src/library/status.ts`). Marking it read in the Library adds the date to
  `finished`. `setReadingStatus` tells the listeners `onMarkedRead` registered when a status becomes `read`, and the
  hub marks each of the record's books finished. A status typed into the note's properties isn't heard, and a book
  marked finished today already is left alone, so the two directions don't loop. Moving the status off `read`
  removes no date, and removing a date doesn't change the status.
- **`date_read` is the first finish, and `finished` is every finish**, decided 2026-12-20. `date_read` is the
  Library's, written once when the status first becomes `read`, and a reread doesn't move it. So a book read again
  this year is in the history view's **Finished this year** but not in a Library collection by `date_read`. Moving
  `date_read` to the latest finish would change what the property means in notes that already have it, so the guide
  explains the difference instead.
- **A book finished with no time on this device** still goes in this device's rollup, with its copy of `finished` and
  no days, so it counts toward the books goals. A rebuild keeps it while its `.orbis` has a date.

### Marking from the reading data

Added 2026-12-22. **Mark as finished** on the `.orbis` view's **Finished** row opens a dialog
(`src/MarkFinishedModal.ts`) with a date and a choice of **Whole book** or **Chapters**. It's one dialog for both, since
both say what was read and when. The row is drawn only while the switch is on.

- **Any date up to today**, the same for every chapter selected. The other ways of marking stay one step, for today.
- **The book and its chapters are separate records.** Finishing the book marks no chapter, or one mark could add 40 to
  a day's goal. Marking every chapter doesn't finish the book.
- **Every contents entry with none under it is offered**, however short, as the command marks a short one too.
- **A chapter that counted within 7 days of the date can't be selected**, before it or after (`countedNear`). It says
  how and when it counted, **Read** by itself or **Marked as read** by hand. The rule for today only has to look back.
- **Every date on the page and in the dialog has its year** (`fullDateLabel`), since a book's record spans years. The
  reading history leaves out the current year (`finishDateLabel`).
- **Each mark is an entry of its own**, as the command's is, a millisecond apart, since an entry is known by its start.
  The start is when it was marked, so a mark for another day shows no time in the list of sessions.
- **The hub writes them** (`HistoryHub.markChapters`), the command's too, whether or not the book is open. It tells an
  open book before it writes, so the chapter can't also count by itself, and the `.orbis` view after, to draw again.
- **A finished date before the finish-by goal was set doesn't reach the goal**, since it's an earlier time through.
- **With the Library on, the date goes with the status**, through `setReadingStatus` and the listeners it tells.
  Otherwise a book finished in June would be finished today as well. `date_read` is written only when it's empty.
- **A past date leaves a note marked `reading` alone when the book was begun again since** (`beganAgain`), its status
  and `date_read` both. That is a later finish or `date_read`, or a later day with a minute or more of reading on any
  device. With none, the date ends the current time through and marks the note read, as when a book finished on Sunday
  is marked on Tuesday. Left `reading`, setting it to `read` in the Library would add a second finish, today's.
- **A chapter is known by its `href`**, so the contents a `.orbis` keeps must have it (`src/toc-entries.ts`). Contents
  kept without one are read again.

### Reading lists

With the Library on. A reading list is a Library collection with a date by which to finish it, e.g. five books by
June.

- **The goal is stored with the collection**, as `readingGoal: { "from": "2026-12-14", "by": "2027-06-30" }`. A
  collection is already one synced file each ([Library](library.md#collections)), and the goal is about the
  collection, not any one book.
- **A book counts as read** when its record has `reading_status: read` with a `date_read` from `from` to `by`. So a
  print book with no file counts too, once it's marked read.
- **A collection's members follow its filters**, so the list grows or shrinks when they change. The goal is always
  over the members now.
- **It shows books left and the date**, e.g. `3 of 5 read · 2 left by Jun 30`, in the history view, the Library
  widget and the collection's own widget. Minutes a day aren't shown, because books with no file have no word count.
  Once every book is read it shows ✓, and past the date with books left, `3 of 5 read · Jun 30 passed`. A list with
  no books is never met.
- **The collection's own widget** is a widget showing the collection's titles, with the line under its heading. Other
  kinds take a slice of the collection, so a count of the slice would say less than the list.
- **Setting it** is on the collection dialog's **Reading goal** tab, offered for title collections while reading
  history is on. It has the date to finish by, the first day books count from and **Clear**. The first day is today
  when left empty. A first day of its own lets a list count a book already read this year, which a goal that always
  started the day it was set couldn't. Saving with reading history off keeps the goal as it was.
- **A partial `date_read`** is compared at its own precision, so a book read in `2027` counts toward a list running
  through 2027. Orbis writes a full date, but a catalog from elsewhere may not.
- **The notice** shows when marking a book read here takes the list from not met to met, on or before its date. The
  note is counted unread and read by hand, since the metadata cache may not have the new status yet. Each device
  keeps the goal it last showed the notice for, as `orbis-history-noticed.list.<id>`, so marking the book unread and
  read again shows nothing new. A status typed into the note's properties isn't heard, as with finished books.
- **Counting reads the vault's title notes**, so it happens only while a collection has a goal. The history view
  counts again a second after the metadata cache stops changing, and when settings change the Library. So does the
  Library's **Reading history** widget. The collection's own widget follows its title notes with the rest of the page.

### Bests and milestones

- **Personal bests**, shown in the reading history view, are the longest daily and weekly streaks, the best day,
  week and month in minutes, the most chapters in a day and the most books in a year. The minutes count reading and
  listening together, as statistics do. The longest weekly streak shows once there is one, and not while the weekly
  streak is off.
- **Milestones**, each shown once as a notice, are total hours (10, 50, 100, 250, 500, 1,000), words
  (100,000, 1 million, then each million) and books finished (10, 25, 50, 100). Words are shown here as a statistic,
  never as a goal.
- **Both are worked out from the rollups**, so neither needs a field of its own. A milestone's notice follows the
  same rule as a goal's.
- **The longest streaks in the bests are the daily and weekly streaks**, with their rest days and rules. Each goal's
  own longest streak is beside it under Reading goals, so the bests don't list them again.
- **A tie keeps the earlier best**, so a best moves only when it's beaten. A week's best counts from the first day of
  the week set, and the year in review's best week counts only the week's days in that year.
- **Each device keeps the highest milestone of each kind it has shown**, or found reached without a notice, as
  `orbis-history-milestone.<kind>`. Several reached at once, such as when history from another device first syncs,
  show the highest, and only when this device's counting reached it.
- **Words read** are each day's `words` from the rollups, added to the days the hub adds up. The open books' words not
  yet written aren't in them, so a words milestone can wait a minute for the next write.
- **The year calendar is a row for each month and a square for each day**, so it fits a sidebar as well as a tab. It
  is shaded in fixed steps (under 15 minutes, under 30, under an hour, an hour or more), not against the year's own
  days, so one year compares with another. It's named by the year's totals to a screen reader.
- **A row of the year opens its month in a dialog, the same on every device** (2026-12-24, `HistoryMonthModal.ts`).
  A year's square is about 8px across on a phone, too small to tap, and tapping one opened **Mark rest days** at what
  was often the wrong date. The month's days are buttons about 44px across. The month was first drawn under the year,
  where its total read as one of the year's and pushed them down the page.
- **The month's name in the row is a button**, which shows that the row can be selected and is the way in for a
  keyboard and a screen reader. A row is at least 24px high on a phone or tablet. It's named by the month and its
  time. The squares are hidden from a screen reader.
- **In the dialog, the month's total is above the days and the day selected is below them**, so the two don't mix.
  The title is always **Reading calendar**, and the month's name is between **‹** and **›**, which change it.
  Selecting a day changes nothing. The **Rest day** switch shows the day's state and changes it, with no second
  dialog. **Mark rest days**, under **Streaks**, is for a range. The months go from the first year read to a year
  ahead, the last day that can be marked.
- **Each state has its own look** (2026-12-24). A ring first meant both a rest day and the day selected. Now the shade
  is reading, a mark under the number is a rest day and the outline is only the day selected. The mark is a circle for
  a weekly rest day and a square for one marked, told apart by shape and not color. A day that is both has a square,
  since its mark can be taken off. The same key is under the year calendar and at the bottom of the dialog
  (`renderKey`). Its shades go from *0 min* to *1 hour+*, since *Less* and *More* didn't say of what.
- **The key calls a weekly rest day a *Daily streak rest day***, as its setting does. *Weekly rest day* suggested the
  weekly streak, where these days don't count.
- **Rest days ahead show in the year as in the month, weekly and marked** (2026-12-24). The year left out the weekly
  ones at first, to avoid a mark on every week to come, but the two calendars then disagreed on one screen. A weekly
  rest day's switch in the month is on and can't be changed, and a line says where to change it.
- **A weekly rest day is judged by the setting in force on that day**, as the streaks judge it (2026-12-24). With
  Saturday and Sunday chosen for two days and then taken off, that weekend keeps its circles, which show why the
  streak went on. Selecting one says *It was a daily streak rest day then*, since the setting says no rest days.
- **The keyboard starts on the day selected**, whose outline stays with the focus ring around it. Tab goes from day to
  day without selecting, and the arrow keys select the day they move to, on into the next month. A redraw keeps the
  keyboard where it was. **‹** and **›** stay enabled at the first and last month, marked `aria-disabled`, since a
  disabled button drops the keyboard.
- **Enter or Space on the day already selected turns its rest day on or off**, so the keyboard needn't go to the
  switch. On another day the key selects it. A click or tap never marks, since a second tap on a day is easy to make
  by accident. A key held down counts once, since the Enter that opened the dialog can still be down.
- **No space is kept for a sixth week or for the line on a weekly rest day.** It was at first, so that nothing moved,
  but most months had two gaps for it. **‹** and **›** are above the days, so they keep their place either way.
- **A year can be chosen** from the first year with reading to this one. The choice lasts while the panel is open.
- **The year in review lists** time, days read, the longest daily streak in the year, books finished, chapters,
  words, the best week and the most-read book, from the rollups' books for each day.

### Goal notices

- **One notice when a goal is met**, once per goal per period, e.g. **Daily reading goal met. 30 minutes today.** or
  **Books goal for 2027 met. 12 books.**
- **Only on the device whose counting crossed the goal**, so opening a second device later doesn't show it again. Two
  devices reading at once, before the rollups sync, could both show it.
- **It stays for 10 seconds** (`GOAL_NOTICE_MS`), as a milestone's and a reading list's do. Obsidian's 4 seconds were
  missed in testing, by someone looking at the page.
- **With the window hidden it waits**, as a milestone's does, until the window shows and the totals are next checked.
  The hub keeps what it owes (`owed` in `src/history-hub.ts`), since reading the totals again after its own write would
  otherwise mark the goal without a notice. One still waiting when its period ends or Obsidian closes is not shown.
  The goal counts all the same.
- **Each device keeps the last period for which it showed each goal's notice**, in its own storage, as the period's
  first day. The keys are `orbis-history-noticed.<goal>`, and `orbis-history-noticed-day` for the daily goal, as it
  was. A goal found met in any other way, by another device's rollup arriving or by a goal set below today's time, is
  marked without a notice.
- **A finish-by goal or a reading list met** before its date shows one too.
- **The readout shows ✓** beside a goal met for the rest of its period.
- **`historyGoalNotices` turns them off.** The ✓ stays.

### The daily-note line

- **Off by default.** With it on, each day's reading is written to that day's daily note, as one line per book, e.g.
  *Read 34 min in [[Sample Book]]*.
- **It follows the Daily notes core plugin's folder and date format**, and does nothing if that plugin is off.
- **Written when a book closes and at midnight**, and updated in place, found by the book's link. A line the reader
  has edited is left alone.
- **It goes under a heading named Reading**, at any level, at the end of that section. With none, `## Reading` is
  added at the end of the note.
- **The line is `- Read 34 min in <link>`**, with listening said apart, as `- Listened 10 min in` or `- Read 30 min
  and listened 10 min in`. Under a minute in a day writes no line.
- **The link is made by `generateMarkdownLink`**, with the book's title shown, so it follows the vault's link format.
- **A line with the book's link is the book's line.** One that still reads as the line would, with any time, is
  replaced. One the reader changed, or wrote with the link, is left alone, and no second line is added.
- **The time is the book's that day across every device**, from the rollups, after this device's write has finished.
  So two devices write the same line, each with the newest totals it has.
- **Written when the book closes, for each day it counted time on, and at midnight for the day just done.**
- **Only a daily note that is there already gets the line.** None is made. The setting is shared, so each device that
  reads writes the line, and two devices that each made the day's note before sync would leave two notes for one day,
  or a conflict. A day whose note is made later gets its line at the next close or at midnight.
- **It's a shared setting**, as the goals are.

### Removing a session

- **The `.orbis` view lists every session by day**, changed 2026-12-20 from the 20 newest under the last 30 days'
  totals. Each day the book was read is a closed fold, newest first, with its total, the chapters finished, the
  listening and the no-input flag if a session has it. Inside are its sessions, each with **×**, which asks
  first. A session from any device can be removed from any device.
- **Why by day.** A day's sessions add up to the day's total, give or take rounding, a sum small enough to check.
  A whole book's list couldn't be checked against the book's total, and dropping short sessions to tidy it would
  have lost real time, pages and chapters. So every session counts, however short, and one under a minute shows
  *under 1 min*, not *0 min*.
- **Times are rounded down**, here as everywhere, so nothing on screen claims more than was read: a goal shows
  `30 of 30` only once it's met, and a day shown as *1 min* is a day read. Sessions then add up to a little under
  a day's total, never over. The finish-by minutes a day are the one exception, rounded up so following them
  finishes on time.
- **A session names the chapters it finished**, and a mark the chapter it's for. The device shows only when more than
  one has read the book. A device with no name is **This device** when it's the one in use (`shownDeviceName`), and its
  id otherwise.
- **Each kind of detail has its own line**, since 2026-12-25: the time and length, the chapters, then the listening, the
  locations and the device, in that order. Run together with dots, they wrapped wherever a phone's width ran out and
  nothing lined up. A mark says **Marked as read** for its length. **×** took the place of a **Remove** button, which
  took a third of the width on a phone, and it matches **Chapters read**.
- **The fold and the day stay open after a Remove**, with focus on the next session, or on the next day when the
  day goes with it. The `.orbis` view redraws whole when its file changes, so it remembers the open folds by their
  `data-orbis-fold` names and the control to focus by its `data-orbis-focus` key (`OrbisDataView.redrawKeeping`).
- **Removing adds `deviceId@start` to `historyRemoved`** in the book's `.orbis`, and never edits another device's
  history file. Each device leaves those sessions out when it builds its rollup.
- **The list is read and written as one step** in the book's `.orbis` write queue, as marking a book finished is, so
  two sessions removed close together both stay removed.
- **Listening long after the last input is flagged** in the list, e.g. *Listening, no input for 3 h*, and on its
  day, so a night of playback is easy to find.
- **The session's locations count again** if they're read later that day.
- **Another device's totals follow once it has the `.orbis` change** and rebuilds its rollup. Until then, its rollup
  still has the session.

---

## Tone

Reading is not a chore, and a goal missed is not a failure.

- **A broken streak is shown plainly**, e.g. `Daily reading goal streak 0 days longest 21 days`, with no red and no
  scolding words.
- **Notices only mark something done**, a goal or a milestone.
- **Every notice can be turned off**, and the ✓ in the readout says the same thing quietly.
- **Nothing counts down**, flashes or asks the reader to come back.
- **Rest days are the reader's to take**, ahead of time or after, with no limit and no reason asked.

---

## Where it shows

1. **The progress indicator.** A new mode, added after the page stops so existing indexes keep their places
   (`LOC_MODE_MAP` in `src/reader/stats-math.ts`, `ProgressMode` in `src/settings.ts`). Today is in the cycle while
   the switch is on, from phase 13 with or without a goal.
   - **Today**, e.g. `⏱ 12 of 30 min today`.
     - With no reading time goal, the minutes today alone, e.g. `⏱ 12 min today`. No streak, since the chip is
       short on purpose. The streaks are in the view.
     - Listening counts only while `countListening` is on, with a goal or without, so the number doesn't change
       when a goal is set. A reader who only listened today, with it off, sees `⏱ 0 min today`.
     - The text a screen reader announces has a version without a goal too.
     - Once met, `⏱ 34 of 30 min today ✓`.
     - Within 15 minutes of the goal, with the pace known, the time to the end of the chapter takes the place of
       "today", e.g. `⏱ 22 of 30 min · 📑 ~6m`. A goal that lands near the end of a chapter gives a natural place to
       stop. The chapter time is the one the Stats tab and the chapter-time mode show, and is left out when it's an
       hour or more.
     - Short on purpose, since the toolbar keeps room for the widest label in the cycle.
     - It has a row after the six modes under **Reading behavior → Reading progress indicator**, shown while the
       switch is on, and is shown unless turned off there.
     - With no daily goal and a weekly one, it shows the week, e.g. `⏱ 1 h 40 of 3 h this week`. With a monthly goal
       and neither of the others, the month, e.g. `⏱ 6 h 20 of 20 h this month`. The shortest period with a goal,
       since it is the one a session moves most (`indicatorTotal` in `src/history-hub.ts`).
   - **No Finish by mode.** One showed the minutes a day, e.g. `🏁 18 min a day to Jan 31`, and was removed before
     release on 2026-12-21. The figure barely moves while you read, and it didn't say whether today's share was done.
     The `.orbis` view and the reading history view show it, with on track or behind. A device that had it shown
     goes back to Book % complete (`renameLegacyProgressModes` in `src/device-settings.ts`).
2. **The book's `.orbis` view** (`src/OrbisDataView.ts`). Two rows in the header, below the reading speed, and the
   **Chapters read** and **Reading sessions** sections under **Reading activity**. Changed 2026-12-20: the goal and
   the finished dates were in the section, then named Reading history, a fold named for the record, where a reader
   looking for **Mark as finished** wouldn't think to open it.
   - **Finish by**, in the header. The date and where it stands on one line, e.g. `Jan 31 · 18 min a day · On
     track`, and under it the end point when it isn't the end of the book, the words left and the recent
     average, e.g. `8 min today` or `12 min a day over the last 3 days`. **Change** opens the dialog, which has
     **Clear**. With no goal, **Not set** and **Set a date**.
   - **Finished**, in the header. The dates the book was finished, each with an × named for screen readers, and
     **Mark as finished**, which opens the dialog. With none, **Not yet**.
   - **Chapters read**, a fold under the **Reading activity** table, e.g. `3 of 24`. It's drawn like the contents, but
     it's part of what was read, not of what's in the book. It was a row in the header at first, where the names had
     half the width and the count was apart from the others. It opens to each chapter's name and the date it last
     counted, in the book's order. Selecting one opens the book there, as in the contents. One marked by hand has an
     ×. One that counted by itself goes with its session. Each counts once here, however often it was read, so **This
     book** no longer has a line that counts rereads. The total is the chapters the open book would count, worked out
     from the location cache (`src/closed-chapters.ts`), and any other one marked. Added 2026-12-22, since the page
     said how many chapters were read, two folds down, and never which.
   - **Reading sessions**, a fold under **Chapters read**, above the line before **Contents**. Both are a record of
     what was read, as the device table is. What's in the book, and what was written in it, is below the line. It was
     after the recall list until 2026-12-22. The heading shows whenever the switch is on. A book never opened has no
     device table, but it can have chapters marked as read.
   - In the section, total time on the book, reading and listening apart, and words read.
   - A row per device, only when more than one device has read the book. Its last 30 days show only when they differ
     from its total, or a book begun this month says the same time twice.
   - Every day the book was read, each a fold holding its sessions, each with **×**. See Removing a session.
   - **Open reading history** is last, the way from one book's sessions to all your reading. It was first until
     2026-12-25, where it came between the section's name and the book's own numbers. It shows with no sessions too,
     since the view has every other book.
   - The section's name shows the number of sessions, as the other folds show their entries.
3. **The reading history view**, which needs no Library. It opens in a tab, which can be moved to a sidebar, from
   the ribbon icon (`calendar-clock`, the view's own), the command **Open reading history** and the button in a
   book's **Reading sessions**. The icon is on the ribbon while the switch is on, as the Library's is, and not on a
   book's ⋯ menu: the view covers all your reading, and that menu is for the book in its pane.
   - Its parts come in this order, tracking first, then streaks as its report, then the reading goals.
   - Before any reading is counted, it shows a line saying so, then only the reading goals, at 0, the finish-by dates
     and the reading lists, so what the reader just set shows at once. Changed 2026-12-20: the goals waited for the
     first session.
   - Today's reading, and its listening if there is any. With both, their total if listening counts, or *doesn't count
     toward reading time goals* after the listening if it doesn't. Until 2026-12-25 **Read today** came first, the time
     that goals count, which with **Count listening time** off is the reading again.
   - The daily and weekly streaks, e.g. `Weekly streak 6 weeks 3 of 5 days this week`, and a **Mark rest days** button.
   - **Reading goals**, each goal set with its period's total against it, ✓ once met, its streak, with the longest
     when that's longer, and its hit rate. Each row names its goal, e.g. **Daily chapters goal**, **Daily chapters goal
     streak** and **Daily chapters goal met**, as the notices do, since several goals can be set at once. The name also
     sets a goal's streak apart from the daily streak, which counts days read at all. Until 2026-12-26 the rows were
     **Daily goal**, **Chapters today**, **Streak** and **Met**.
   - **Finish by**, each book with a finish-by date, the soonest first, with where it stands, plus on track or
     behind, e.g. `18 min a day to Jan 31 · On track`. Selecting one opens it, and **Change** beside it opens the
     finish-by dialog (`openFinishByFor`), with the end points from the contents the `.orbis` keeps. Its name for a
     screen reader says which book. Added 2026-12-20. Before, the state was a note on the book in Recently read, which
     lists only the 10 latest, so a book set aside fell off it, and a book with a date and no reading time was never
     there.
     - A goal passed and not reached stays until the reader sets a new date or clears it. A goal reached stays until
       its date passes.
     - The words left come from the book's files, as in the `.orbis` view (`src/finish-by-book.ts`, shared by both).
       The panel draws at once, so `FinishStates` in the hub works each one out in the background and holds it. The
       row shows the date alone until then. It's worked out again when the day, the book's time or its `.orbis`
       changes.
     - A book with a finish-by date and no time on a device still gets a rollup entry there, as a book with a date
       finished does (`keepsEntry`), so the section has it before any reading.
   - Minutes for each of the last 30 days, reading and listening apart, with rest days shown as rest days. The
     image's name counts them, e.g. *2 rest days*.
   - **Recently read**, the 10 books read most recently, with their time and the date last read. Selecting one opens
     it. Renamed 2026-12-20 from Recent books, which didn't say recent in what way, and Obsidian's Recent files means
     opened. A book is here once time on it counts, which opening alone doesn't do, nor marking a chapter as read.
   - Books finished this year, and reading lists with their goals.
   - Personal bests.
   - A year calendar, a square a day shaded by minutes, for this year or any earlier one, with a mark on each rest
     day, past or ahead, a rest weekday or a day marked. Selecting a month's row opens that month in a dialog, with
     days large enough to tap, each day's time and a **Rest day** switch. The last 30 days aren't selectable.
   - A year in review for any year, with its time, days read, books finished, chapters, words, the longest streak,
     the best week and the most-read book, which opens it.
   - **Every book title opens its book**, in a new tab since the view isn't one to navigate away from, or at its tab
     if it's open. The titles are in the link color, Obsidian's sign of something that opens, and a book row has no
     fill until hovered. Changed 2026-12-20: the rows had Obsidian's button fill, which read as selected, and their
     titles were plain text, so nothing showed they could be selected.
4. **The Library widget**, for people who use both. A widget kind, **Reading history**, showing the same panel as the
   history view. It's offered only while both switches are on, and draws nothing while reading history is off, so a
   dashboard keeps it through the switch going off and on. It draws from no collection, and follows the totals as
   they move without the rest of the Library being drawn again. See [Library](library.md).
   - **Each widget can show only some of the parts**, chosen with a switch each on its **Properties** tab. The history
     view always shows them all.
   - **All of them is stored as nothing** (`historyParts` absent), so a part added later shows in those widgets too. A
     part stored by a newer version is left out here and kept when the widget is saved.
   - **The last part on can't be switched off.** When none of the parts chosen has anything to show, a line says so.
   - **The order is the panel's.** Two widgets put the parts in another order, so there's no list to reorder.

### Setting goals

- **Goals in time, chapters and books**, the weekly streak and the listening switch, on the Reading streaks and
  goals settings page. Rest weekdays in the **Daily streak rest days** dialog from there.
- **A finish-by date** from the `.orbis` view, the book's ⋯ menu or the command **Set a finish-by date for this
  book**. It opens a date field and an end point chosen from the contents, with **Clear** beside them.
- **The book's ⋯ menu** has a group of its own under **Show reading data** while the switch is on: **Set a
  finish-by date…** and, while the Library is off, **Mark as finished**. Both use `calendar-clock`, since the
  menu's icons name the system. The whole menu is in `src/book-menu.ts`, so its order is seen in one place.
- **A reading list's date** on the collection's settings.

### Marking rest days

- **Daily streak rest days**, a dialog opened from the settings page's **Choose**, has a checkbox for each day of
  the week from the week's first day, with **Save** and **Cancel**. Saving makes one change dated today, however many
  days changed. Its one line asks for the days the reader usually doesn't read. What a rest day does, and that a
  change applies from today, are in the guide.
- **Toggle today as a rest day**, a command, marks today in one step or takes the mark off, and a notice says which.
  Until 2026-12-21 it only marked, and was hidden once today was marked. That left no quick way back, and a hotkey
  that did nothing. Only the mark changes, so a rest weekday stays a rest day.
- **Mark rest days**, a command and a button in the view and on the settings page, opens a dialog with a first and a
  last date, both today at first. **Mark** marks each day from the first to the last, and **Unmark** takes their
  marks off. Below, it lists the days marked from 30 days ago to a year ahead, each with a button to unmark it.
  - **It stays open after a change**, so several ranges can be marked in a row, and the list shows each change. It
    closes with **Done**.
  - **At most a year of days at a time, ending no more than a year ahead.** Outside that, **Mark** and **Unmark** can't
    be selected, and a line says why. A year typed wrong can't mark centuries.
  - **Unmark changes only the days marked.** With none in the range, a notice says so, and nothing is written.
  - **The days listed follow changes made on another device** while it's open.
  - **A day unmarked from the list hands the keyboard to the next day**, or to **Mark** when it was the last.
- **A notice is displayed after each change**, e.g. **3 days marked as rest days.**
- **Both follow the switch**, as the other commands do.
- **A change is in this device's file before the notice shows.** A read of the files that began before it can't
  put the old days back, and this device's own file is read where it was written, before the vault lists it.

---

## What it is not

- **Not a goal in pages, locations or words.** See [Decided with the reader](#decided-with-the-reader).
- **Not exact.** It counts time with the book in front of the reader and input recently. A reader who stares out of
  the window for 90 seconds is counted. A reader who reads one dense page for 3 minutes without touching anything
  loses a minute, unless they raise the cut-off.
- **Not backfilled.** History starts when the switch is turned on. Earlier days can't be rebuilt from what Orbis kept.
- **Not a log of reading elsewhere.** Print books and other apps are not entered by hand. A print book can still be
  marked read in the Library, which counts toward a reading list.
- **Not sent anywhere.** It is files in the vault, like everything else Orbis keeps.

---

## Built in phases

Each phase is its own commit. Phases 1 to 6 are the first version. Each later phase is released when it's done, with
its own guide, test plan and CHANGELOG changes.

1. **This document**, reviewed before any code.
2. **The capability without a face.** The switch, its settings page and Setup item, the clock, the per-book files,
   goals with their history, the rollup and the unit tests. History can be checked in the files.
3. **Today.** The progress indicator's **Today** mode with the chapter's end, the reading history view with the daily
   goal and its streaks, and the goal notice.
4. **Finish by.** The `.orbis` section with session removal, the finish-by date and end point with their command and
   a **Finish by** mode, removed before release.
5. **The Library widget.**
6. **The guide**, a test plan and the CHANGELOG. The first version is released.
7. **More goals in time and days.** Minutes a week, a month and a year, minutes of listening, days read a week, the
   first day of the week, rest days and one missed day a week, and the Today mode showing the week.
8. **Finished books.** **Mark as finished**, the finished dates and the Library sync, then books a week, a month and
   a year.
9. **Chapters a day.** Counting chapters read, and the goal.
10. **Bests and the year.** Personal bests, milestones, the year calendar and the year in review.
11. **The reminder and the daily-note line.** The reminder is dropped in phase 13.
12. **Reading lists**, with the Library on.
13. **Goals and streaks simplified**, before the first release. See
    [Phase 13, goals and streaks simplified](#phase-13-goals-and-streaks-simplified). Each step is its own commit.
    - This document's changes, reviewed before any code.
    - The goals entry's new shape, the daily and weekly streaks, each goal's streak with rest days, hit rates and
      marked rest days with their file, in the pure modules with unit tests.
    - The settings page.
    - The view, the Library widget, the commands and the **Mark rest days** dialog.
    - The guide, the test plan, the CHANGELOG and the e2e tests, in the tracking-first order.
      - The guide's overview opens with tracking, then streaks and goals. Streaks become their own section, after
        What counts as reading and before Goals.
      - The CHANGELOG's reading history entry lists tracking, streaks and goals in that order.
      - The settings reference's Today mode row and the guide's Today section cover the mode without a goal.
      - The rules taken out of the settings descriptions, in the guide's settings reference and Reading History page.
      - The three descriptions in the table under
        [Phase 13, goals and streaks simplified](#phase-13-goals-and-streaks-simplified).

### Code

- `src/reading-history.ts`. Pure, with the clock's rule, the midnight split, the location test and the once-a-day
  rule, merging rollups, periods and their totals, goals in force, streaks with rest days, bests, milestones, the
  finish-by numbers and when a notice is due.
- `src/history-recorder.ts`. Pure too, for one open book's counting. Turns ticks, input, the pane's state and the
  pages shown into sessions, with every call told the time, so a test can run a day in a few lines.
- `src/history-store.ts`. Reads and writes the per-book files and the rollup, rebuilds the rollup, and reads and
  writes this device's marked rest days.
- `src/reader/ReadingHistory.ts`. The reader's collaborator. Holds the timer and the input listeners, feeds the
  recorder from the relocate handler, beside `recordWpmSample`, and writes what it hands back.
- `src/settings-history.ts`. The settings page, modeled on `src/settings-recall.ts`. The chapters and books rows
  draw their two dropdowns themselves (`SettingDefinitionRender`), since a row's `control` is one control.
- `src/history-hub.ts`. One per plugin. Adds every device's rollup up with the open books' time not yet written, reads
  the rollups again when one changes and shows the daily goal's notice. Keeps each open book's finish-by goal, saves
  goals and removes sessions, and keeps the rollup's copy of each `.orbis` current.
- `src/listened-text.ts`. Pure. Decides which sentences were heard and which locations that makes read.
- `src/chapters-read.ts`. Pure. Decides which contents entries are chapters, the locations each spans, and when one
  counts.
- `src/history-bests.ts`. Pure, with personal bests, the milestones reached, a year in review and a day's shade in the
  year calendar.
- `src/history-year.ts`. The panel's personal bests and year in review, with the year calendar.
- `src/history-month.ts`. Pure, with a month's days and total, and which months can be shown.
- `src/HistoryMonthModal.ts`. The month dialog.
- `src/history-rows.ts`. The rows the panel and the `.orbis` view are drawn from.
- `src/daily-note-line.ts`. Pure, with the daily-note line, where it goes and when it is left alone.
- `src/history-daily-note.ts`. Writes the daily-note line, following the Daily notes core plugin's settings.
- `src/reading-lists.ts`. Pure. Decides when a book counts toward a reading list, where a list stands and when its
  notice is due.
- `src/history-lists.ts`. Counts the reading lists over the title notes, writes a list's line and shows its notice.
- `src/collection-goal.ts`. The collection dialog's **Reading goal** tab.
- `src/finished-books.ts`. Pure. Marks a book finished and takes a date out, and finds the books finished on each day
  and the ones finished in a year.
- `src/history-periods.ts`. Pure, with weeks, months and years, a goal's total and whether it was met, the daily and
  weekly streaks, each goal's streak and hit rate with rest days, and when each goal's notice is due.
- `src/rest-days.ts`. Pure. Merges every device's marked rest days and decides whether a day is a rest day.
- `src/RestDaysModal.ts`. The **Mark rest days** dialog.
- `src/WeeklyRestDaysModal.ts`. The **Daily streak rest days** dialog, for the rest weekdays.
- `src/history-format.ts`. How a time and a date are written, for the panel, the reading data and the notices.
- `src/history-panel.ts`. The panel, shared by the history view and the Library widget, which each redraw it only when
  what it shows has changed (`livePanel`).
- `src/history-parts.ts`. Pure. The panel's parts in order, and which of them a widget shows and stores.
- `src/HistoryView.ts`. The history view.
- `src/history-setup.ts`. Registers the hub, the view and the commands, and opens the finish-by dialog.
- `src/mark-finished.ts`. Marks a book finished with the Library kept in step both ways, and offers **Mark as
  finished** at the end point. Apart from `history-setup.ts`, so the reader needn't import the history view.
- `src/finish-by.ts`. Pure, with the book's fields in its `.orbis`, the minutes a day, on track and behind, and the
  `.orbis` view's **Finish by** row for a goal.
- `src/FinishByModal.ts`. The finish-by dialog, and `openFinishBy`, which the book's ⋯ menu can use without importing
  the history view.
- `src/book-menu.ts`. The open book's whole ⋯ menu, this group among the others, arranged in one place. The book's
  view does the work and passes what the menu needs.
- `src/history-section.ts`. The `.orbis` view's **Finish by** and **Finished** rows and its Chapters read and
  Reading sessions sections.
- `src/MarkFinishedModal.ts`. The **Mark as finished** dialog.
- `src/closed-chapters.ts`. Pure. The chapters of a book that isn't open, and which were read and when.
- `src/toc-entries.ts`. Pure. The contents a `.orbis` keeps, each entry with its `href`.

---

## Tests

- **Unit**
  - The clock adds nothing after the cut-off, and caps a suspended gap.
  - The cut-off is read in range and on a 15-second step, and a session records it.
  - Listening never counts as reading too.
  - Time across midnight is split into two sessions.
  - A location counts once a day. A quick page, a jump and a return count nothing new.
  - A sentence skipped or paused isn't heard, and a location counts once half of it is.
  - A chapter read over two days counts on the second. A jump to its last page counts nothing, and a short entry is
    not a chapter.
  - A chapter can't be marked within 7 days of a time it counted, before or after, and chapters marked together each
    have a key of their own.
  - A closed book's chapters are the open book's, and are listed in its order, each once.
  - Rollups merge across devices, rebuild from the per-book files and leave out removed sessions.
  - A goal changed today judges today by the new value and yesterday by the old.
  - Weeks follow the first day set, and months and years the calendar.
  - The daily and weekly streaks and each goal's streak and hit rate, with the period still going, rest weekdays,
    marked rest days and a goal stopped and set again, and the longest of each.
  - Marked rest days merge across devices, with the newest change for a date winning.
  - A goals entry from before phase 13 reads as the defaults.
  - Listening counts toward the minutes and a day read only while `countListening` is on.
  - The Today mode shows the minutes today with no goal, and is in the cycle whenever the switch is on.
  - Finish-by minutes a day, on track and behind, to an end point and to the end of the book, and nothing shown before
    the pace is known.
  - A notice is due once per goal per period, and only on the crossing device.
  - Books finished per period, with a book finished twice. A reading list counts only books read between its dates.
  - Bests and milestones from a made-up year of rollups.
- **End to end, on the desktop**
  - With the switch off, nothing is written and nothing shows.
  - With it on, turn pages slowly, then follow a link and come back. The history file lists only the locations shown,
    each once, with time counted. The rollup agrees.
  - Removing a session takes its time out of the history view.
  - With the Library off, the history view and the Today mode work.
  - Marking yesterday as a rest day keeps the daily streak, and the view shows the rest day.
- **On devices.** Read for a few minutes on a phone and on a desktop. Today shows the sum. A phone left alone stops
  counting. Listening with text-to-speech adds listening minutes, and counts chapters behind the full-screen player.

---

## Open questions

- **A goal stopped and set again starts its streak over.** Passing over the periods without it would keep a streak
  that the reader chose to stop. Worth checking once readers use it.
- **The chapters choices for a week and a month** are guesses, sized from a chapter of 3,000 to 5,000 words and 30
  minutes a day, then about doubled. Books with short chapters, and contents that list sections, count more. A list
  that's too short stops a reader from setting the goal they want, so the top ends err high.

- **The default cut-off.** 2 minutes is a guess between EzReader's 30 seconds, which loses slow pages, and counting a
  phone left alone. Worth checking after some real use.
- **Non-linear sections.** Leaving sections marked `linear="no"` out of words left would help the end of the book as
  an end point, but only where the publisher marked them, and back matter is usually linear. Choosing an end point is
  the main answer, so this is worth doing only if it's cheap.
- **What a chapter is in a deep contents.** Taking entries with nothing under them works for most books. In a
  textbook whose contents go down to 1.1 and 1.2, those sections would count as chapters. A higher
  **Minimum chapter length** helps only where they're short. The 80% is a guess too.

## Later

- **A cut-off that stretches for long pages.** The setting, or the time the page's words take at the reader's pace,
  whichever is longer. It handles dense pages without a setting, but is harder to explain, and a new book's pace
  isn't known.
- **Pace from other books** for a new book's finish-by goal, until its own pace is known.
- **The Library record.** A few summary fields, such as total time and last read, written to the record so Bases and
  collections can use them. Only with the Library on and a record for the book.
