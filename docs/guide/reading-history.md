# Reading History

← [User Guide](README.md)

---

## Overview

Reading history records how long you read and listen each day, in every book and on every device. It also records the books that you finish. You can set five kinds of goals:

- **Time goals**, for minutes a day, a week, a month or a year, across every book. Reading and listening both count.
- **Listening goals**, for minutes a day, a week, a month or a year. Only listening counts.
- **Day, chapter and book goals**, for days read a week, chapters read a day, or books finished a week, a month or a year.
- **Finish by a date**, for one book, with the minutes a day that it needs.
- **Reading lists**, with the Library on. A reading list is the books in a collection, with the date by which you want to read them.

Each goal for a day, a week, a month or a year has a streak of the periods in a row that you met it.

You can see your history in the progress indicator, in the reading history view, in a book's reading data and on a Library dashboard. The reading history view also shows your personal bests and a year in review for each year. Reading history does not need the Library.

Your history is stored in files in your vault, like the rest of your reading data. Nothing is sent anywhere. See [Where your history is stored](#where-your-history-is-stored).

---

## Turn on reading history

Reading history is off until you turn it on. To turn it on, do one of these:

- In **Settings → Orbis Reader → Setup**, select **Enable** on **Reading history**.
- In **Settings → Orbis Reader → Reading history**, turn on **Enable reading history**.

The setting is shared with your other devices.

History starts when you turn it on. Reading from before then is not counted.

While it is off, nothing is recorded and nothing of reading history shows:

- The progress indicator has no **Today** or **Finish by** mode.
- The reading history commands are not offered.
- The reading data has no **Reading history** section.
- A Library dashboard does not show its **Reading history** widget.
- Settings shows only the switch on the **Reading history** page.

Turning it off does not delete your history. When you turn it on again, it is all there.

---

## What counts as reading

### Time

Time counts while the book is in front of you and you are using it:

- The book's tab is the active tab, and Obsidian is not hidden. On a computer, the Obsidian window also has focus.
- There was input in the last 2 minutes. A page turn, a scroll, a touch, a key press or a pointer move is input.

After 2 minutes with no input, time stops counting until the next input. So a phone left on the table does not add to your history. You can change the 2 minutes with **Idle cut-off**. See [The idle cut-off](#the-idle-cut-off).

While read-aloud is playing, the time counts as listening, whether or not there is input. Listening also counts with the screen locked. Time is never counted as reading and listening at once. Your history shows reading and listening apart, and the goals count them together.

### Pages read

A page counts as read only if it was on screen long enough to read its words. Each location in a book counts at most once a day.

So when you follow a link or use **Go to**, the pages that you skipped do not count. When you go back, the page you came from does not count again. Pages that you turn past quickly do not count either.

### Chapters read

A chapter counts as read on the day that you read its last page, if you read at least 80% of it in the last 7 days. The reading can be on any device.

- **A chapter is an entry in the book's contents with no entries under it.** A part that contains chapters is not a chapter. Nor is an entry with fewer than 500 words, such as a dedication.
- **A chapter that you read over two days counts on the second day.** Going straight to a chapter's last page counts nothing.
- **A chapter that counted does not count again for 7 days.** After that, reading it again counts it again.
- **A book with no contents has no chapters.** Its time still counts.

### Days

A day is the date on the device that you read with. Reading that goes past midnight counts on each day for the time on that day.

---

## Goals

### Set a goal

Go to **Settings → Orbis Reader → Reading history** and select a value for each goal that you want. **No goal** is the default for each.

| Goal | Where | What it counts |
|---|---|---|
| **Minutes a day**, **Minutes a week**, **Minutes a month**, **Minutes a year** | Under **Goals** | Reading and listening together |
| **Days read a week** | Under **Goals** | Days with at least 1 minute of reading or listening. The other days are free, whichever they are |
| **Chapters a day** | Under **Goals** | Chapters that you read, in any book. See [Chapters read](#chapters-read) |
| **Listening a day**, **Listening a week**, **Listening a month**, **Listening a year** | Under **Listening goals** | Listening with read-aloud alone. It counts toward the minutes goals too |
| **Books a week**, **Books a month**, **Books a year** | Under **Books goals** | Books that you marked as finished. A book finished twice counts twice. See [Finished books](#finished-books) |

Each goal counts every book and device. A month and a year are calendar months and years.

A change applies from today. A day before the change keeps the goal it had, so changing a goal does not change your streak. A week, a month or a year is judged by the goal on its last day. So a weekly goal that you raise on a Wednesday is the goal for that whole week.

### The first day of the week

**First day of the week** sets where a week starts, for the weekly goals and the missed day a week. **The default for your language** is the default. You can select **Sunday**, **Monday** or **Saturday** instead.

Changing it regroups your history into the new weeks. It does not change any file.

### Streaks

Each goal has its own streak. For a daily goal, it is the days in a row that you met the goal. For a weekly goal, it is the weeks in a row, and so on. The longest streak you have had is shown beside it.

- **The period going on does not break the streak until it ends.** Until you meet this week's goal, the weekly streak counts to last week.
- **With no goal set**, the reading history view shows the days in a row that you read for at least 1 minute.
- **A period before you set a goal** counts toward the streak if you read in it for at least 1 minute.

### Rest days and a missed day

These are for the daily goals, **Minutes a day**, **Chapters a day** and **Listening a day**. They are under **Daily streak**, which shows once you set a daily goal.

- **Rest days.** Check the days of the week that you rest. A rest day that misses the goal is passed over and does not break the streak. A rest day that meets the goal adds to the streak.
- **One missed day a week.** When it is on, missing the goal on one day a week does not break the streak. The missed day adds nothing.

Like the goals, a change applies from today, so your past streaks do not change.

### Goal notices

When you meet a goal, a notice is displayed, such as **Daily reading goal met.** with your minutes today or **Weekly reading goal met.** with your time this week. Each goal's notice shows once in each period, on the device whose reading met the goal. A books goal's notice shows on the device where you marked the book as finished.

A goal that was met another way, such as by reading on another device or by lowering the goal, shows no notice.

### Milestones

A notice also shows once when your reading reaches a milestone, such as **You’ve read for 100 hours in all.**

| Milestone | When |
|---|---|
| Hours | 10, 50, 100, 250, 500 and 1,000 hours of reading and listening |
| Words | 100,000 words, 1 million, then each million after that |
| Books | 10, 25, 50 and 100 books marked as finished |

Like a goal's notice, a milestone's notice shows on the device whose reading reached it. **Notice when a goal is met** turns these notices off too.

To stop the notices, turn off **Notice when a goal is met** in **Settings → Orbis Reader → Reading history**. The progress indicator still shows ✓ when you meet the goal.

### The reminder

A reminder can tell you what is left of your daily goal later in the day. It is off by default, and it needs a **Minutes a day** goal.

1. Go to **Settings → Orbis Reader → Reading history**.
2. Under **Reminder and daily note**, select a time in **Reminder**, such as 6:00 PM.

After that time, when Obsidian opens or comes back to the front, a notice shows how much is left, such as **18 minutes left for today’s reading goal.** It shows once a day on each device, and not once you meet the goal.

Obsidian has to be running for the reminder to show. So there is no reminder at the time itself, only the next time you open Obsidian or come back to it.

---

## Today in the progress indicator

The **Today** mode shows your minutes today against the daily goal. With no daily goal and a weekly one, it shows the week. It is in the progress indicator's cycle while reading history is on and a daily or weekly goal is set.

| Example | What it means |
|---|---|
| `⏱ 12 of 30 min today` | You read or listened for 12 minutes today, and the goal is 30 |
| `⏱ 34 of 30 min today ✓` | You met the goal |
| `⏱ 22 of 30 min · 📑 ~6m` | You are within 15 minutes of the goal, and the chapter ends in about 6 minutes. A chapter end near the goal is a good place to stop |
| `⏱ 1 h 40 of 3 h this week` | With only a weekly goal, your time this week against it, with ✓ once you meet it |

The chapter end shows only for the daily goal, when your reading speed for the book is known and the chapter ends in less than an hour.

Today counts every book and device. It updates as you read.

To remove **Today** from the cycle, uncheck **⏱ Today** in **Settings → Orbis Reader → Reading behavior → Reading progress indicator**. See [Reading Progress](reading-progress.md#progress-modes).

---

## The reading history view

To open the reading history view, run **Open reading history** from the command palette. It opens in a tab. You can move the tab to a sidebar.

| Section | What it shows |
|---|---|
| **Today** | **Read today**, then your **Reading** and **Listening** today |
| **Goals** | Each goal that you set, with its period's total against it and **✓ met** once you meet it. Under each, its **Streak** and the longest. With no goal set, this is **Days read in a row**, with **Current** and **Longest** |
| **Last 30 days** | A bar for each day, with reading and listening apart, and a line at the daily goal if one is set. Below it, **Days read** and **Time in all** |
| **Recent books** | Up to 10 books, the most recently read first, each with its time and the date you last read it. A book with a finish-by date shows it too. Select a book to open it |
| **Finished this year** | The books that you marked as finished this year, the latest first, each with its date. Select a book to open it |
| **Personal bests** | **Most days read in a row**, your **Best day**, **Best week** and **Best month** in time, the **Most chapters in a day** and the **Most books in a year**, each with when it was. A tie keeps the earlier best |
| **Year in review** | A year to choose, this year first. Below it, the year calendar and the year's totals. See [Year in review](#year-in-review) |

The view updates as you read, and when reading from another device syncs.

### Year in review

Select a year from the list. You can choose any year since the first year that you read.

The year calendar has a row for each month and a square for each day. The more you read on a day, the darker its square, in your accent color. The days still to come are outlines. To see a day's time, hover over its square or touch it.

| Square | Time that day |
|---|---|
| Gray | Under 1 minute |
| Light | 1 to 15 minutes |
| Middle | 15 to 30 minutes |
| Dark | 30 minutes to 1 hour |
| Darkest | 1 hour or more |

Below the calendar are the year's **Time in all**, **Days read**, **Most days read in a row**, **Books finished**, **Chapters read** and **Words read**. Then come the **Best week** and the **Most-read book**, each with its time.

---

## Finish a book by a date

A finish-by goal is the date by which you want to finish one book. The progress indicator shows the minutes a day that it needs.

### Set a finish-by date

1. Open the book.
2. Run **Set a finish-by date for this book** from the command palette.
3. Under **Date**, select the date.
4. Optional: Under **End point**, select the last chapter that you want to read.
5. Select **Save**.

You can also set a date from the book's reading data. Select **Set a date** in its **Reading history** section. See [In the book's reading data](#in-the-books-reading-data).

**End point** is **End of the book** at first. Most books end with an index, notes or other back matter that you may not read. Select the last chapter to leave them out, so that the minutes a day are not too high. You can also select an earlier chapter if you mean to read only part of the book.

To change the date or the end point, do the same steps. To remove the goal, open the dialog and select **Clear**.

The finish-by date is stored with the book, so it is shared with your other devices. Each book can have one finish-by date.

### Finish by in the progress indicator

The **Finish by** mode is in the progress indicator's cycle while reading history is on and the book has a finish-by date.

| Example | What it means |
|---|---|
| `🏁 18 min a day to Jan 31` | Read for 18 minutes a day to reach the end point by January 31 |
| `🏁 Jan 31 · Gathering data…` | Your reading speed for this book is not known yet |
| `🏁 Jan 31 ✓` | You reached the end point |
| `🏁 Jan 31 passed` | The date has passed |

The minutes a day are the words left to the end point, at your reading speed for the book, spread over the days left. The days left include today and the finish-by day. The minutes are rounded up, so if you read them each day you finish on time.

Your reading speed for each book takes a few minutes of reading to learn, 8 pages. Until then, the mode shows **Gathering data…**. See [Reading speed](reading-progress.md#reading-speed-wpm).

The year shows only when the date is not this year.

To remove **Finish by** from the cycle, uncheck **🏁 Finish by** in **Settings → Orbis Reader → Reading behavior → Reading progress indicator**.

### Reaching the end point

You reach the end point when the page with its last location counts as read. A notice shows **Finish-by goal reached.** It follows **Notice when a goal is met**. The notice also has a **Mark as finished** button. See [Finished books](#finished-books).

Marking the book as finished also reaches the goal.

Going to the end of the book without reading it does not reach the end point.

When you set a new date or a new end point, the goal starts again. If the date passes first, set a new date or clear the goal.

---

## Finished books

Reading history records the dates that you finish each book. These count toward the books goals and show under **Finished this year** in the reading history view.

Reaching the last page does not mark a book finished, because most books end with back matter that you may not read. Mark it yourself in one of these ways:

- **At the end.** When the page with the book's last location counts as read, a notice shows **You reached the end.** Select **Mark as finished** in the notice. With a finish-by goal, the notice shows at its end point instead.
- **From the command palette.** Open the book and run **Mark this book finished**.
- **From the reading data.** In the book's **Reading history** section, select **Mark as finished** under **Finished**.
- **From the Library.** Mark the book **read** in the Library. See [With the Library](#with-the-library).

The notice at the end shows once each time you open the book. It does not show if you marked the book as finished today.

Each time you mark a book as finished, today's date is added. If you read a book again and mark it as finished again, it has two dates, and counts twice. A book can have one date a day.

### Remove a date

1. Run **Show reading data for this book**.
2. In the **Reading history** section, find the date under **Finished**.
3. Select **Remove**.
4. In the **Remove this date?** dialog, select **Remove**.

The book no longer counts as finished on that date, on any device. The Library's reading status does not change.

### With the Library

With the Library on and a title note for the book, the two stay in step:

- Marking the book as finished sets the note's reading status to **read**. The first time, it also sets **Date read**.
- Marking the note **read** in the Library adds today's date to the book's finished dates. This works from the Library's status menu and from **Set reading status**. A status that you type into the note's properties is not counted.

Changing the status from **read** to another status does not remove a finished date.

---

## Reading lists

With the Library on, a collection can be a reading list, a set of books to read by a date, such as five books by June.

### Set a reading list

1. Go to **Settings → Orbis Reader → Library**.
2. Under **Title note collections**, select the pencil on a collection, or add one.
3. Select the **Reading goal** tab.
4. In **Finish by**, enter the date.
5. Optional: In **Count books read from**, enter the first day. If you leave it empty, it's the day you save.
6. Select **Save**.

The **Reading goal** tab shows while reading history is on. To remove the goal, select **Clear** on the tab, then **Save**.

### What counts

A book counts when its title note's reading status is **read** and its **Date read** is from the first day to the finish-by date. A print book with no file counts too, once you mark it read.

The list is the books in the collection now. If you change the collection's filters, or a book's properties no longer match them, the list changes.

Marking a book as finished sets **Date read** only if the note has none. If you read a book again, change its **Date read** for it to count.

### Where it shows

- In the reading history view, under **Reading lists**, such as `3 of 5 read · 2 left by Jun 30`. Once every book is read, it shows ✓.
- Under the heading of a dashboard widget that shows the collection's titles.
- A notice, **Reading list goal met**, shows once when you mark the last book **read** on or before the date. **Notice when a goal is met** turns it off. A status that you type into the note's properties shows no notice.

---

## In the book's reading data

A book's reading data has a **Reading history** section while reading history is on. To open the reading data, run **Show reading data for this book**. See [The .orbis File](orbis-file.md).

| Part | What it shows |
|---|---|
| **Finish by** | The **Date** and **End point**, and **Where it stands**. **On track** or **Behind** compares the minutes a day that the goal needs with your average on this book over the last 7 days. **Words left** is the words to the end point. **Change** and **Clear** change the goal. With no date, it shows **Set a date** |
| **Finished** | The dates that you marked the book as finished, each with **Remove**. **Mark as finished** marks it today. See [Finished books](#finished-books) |
| **This book** | Your **Reading** and **Listening** in this book, the **Words read** and, once a chapter counts, the **Chapters read** |
| **Devices** | Your time in this book on each device, in all and in the last 30 days. Shown when more than one device has read the book |
| **Last 30 days** | Your time in this book on each day you read it |
| **Recent sessions** | The 20 newest sessions, each with its date, time, length, device, locations and chapters read. Each has **Remove** |

The book is not open here, so **Words left** is an estimate, from where you last read on any device. The progress indicator in the open book is exact.

A session that listened for 30 minutes or more after the last input is marked, for example *Listening, no input for 3 h*. This helps you find read-aloud that played on after you stopped.

### Remove a session

1. In the **Reading history** section, find the session under **Recent sessions**.
2. Select **Remove**.
3. In the **Remove this session?** dialog, select **Remove**.

The session's time comes out of your totals on every device. Another device's totals change once it has the book's synced reading data.

---

## On a Library dashboard

A dashboard can show the same panel as the reading history view. Add a widget and set **Shows** to **Reading history**. See [Add a widget to a dashboard](library-dashboards.md#add-a-widget-to-a-dashboard).

**Reading history** is offered only while reading history is on. The widget uses no collection, so its other tabs have nothing to set. While reading history is off, the widget shows nothing, and it comes back when you turn reading history on.

---

## In your daily note

Reading history can write each day's reading to that day's daily note, with a line for each book. It is off by default.

1. Make sure the **Daily notes** core plugin is on, in **Settings → Core plugins**.
2. Go to **Settings → Orbis Reader → Reading history**.
3. Under **Reminder and daily note**, turn on **Add a line to the daily note**.

When you close a book, and at midnight while it is open, its line is written to the note for that day, such as:

```markdown
## Reading

- Read 34 min in [[sample-book.epub|Sample Book]]
- Read 20 min and listened 15 min in [[other-book.epub|Other Book]]
```

- **The line counts every device.** It has the book's time that day on all your devices.
- **It goes under a heading named Reading**, at any level. With no such heading, a `## Reading` heading is added at the end of the note.
- **The line is updated in place.** It is found by the link to the book, so each book has one line.
- **A line that you change is left alone.** If you edit the line, or write your own line with the link to the book, it is not changed again.
- **A day under 1 minute in a book writes no line.**
- **The note follows your Daily notes settings**, for its folder and its date format.
- **Only a note that exists gets the line.** Orbis does not create the daily note, so that two devices cannot each create the same day's note. Create the note first, such as with **Open today's daily note**. If you create it later in the day, the line is added the next time that you close a book, or at midnight while one is open.
- **With the Daily notes core plugin off**, nothing is written.

## The idle cut-off

**Idle cut-off** is how long time counts after your last input. It is in **Settings → Orbis Reader → Reading history**, under **On this device**.

The choices go from 30 seconds to 3 minutes, in steps of 15 seconds. The default is 2 minutes.

- If you read slowly, or a page has a lot of text, select a longer cut-off. Then a long page counts in full.
- If you often leave the book open while you do something else, select a shorter one.

It is set on each device, because how long a page takes depends on how much text fits on the screen.

---

## On more than one device

Your totals add up the reading from every device that syncs the vault. Each device writes only its own files, so two devices never write the same file.

The other devices count only while **Use this vault on more than one device** is on, in **Settings → Orbis Reader → Devices**. With it off, only this device's reading counts.

### Shared with your other devices

- **Enable reading history**
- Every goal, with the goals that you had before, the rest days and **One missed day a week**
- **First day of the week**
- **Notice when a goal is met**
- **Reminder** and **Add a line to the daily note**
- Each book's finish-by date and end point
- The dates that you finished each book
- The sessions that you removed
- Your history

### Set on each device

- **Idle cut-off**
- Which progress mode the indicator shows, and the **⏱ Today** and **🏁 Finish by** switches

See [Sync and Devices](sync-and-devices.md).

---

## Where your history is stored

| File | Where | What it contains |
|---|---|---|
| `<book>.history.<deviceId>.json` | In the `!orbis-data` folder beside the book | One device's history of the book, with its sessions for each day |
| `orbis-history.<deviceId>.json` | In `!orbis-data/sync`, or your **Vault folder for configuration files** | One device's totals for every book, by day, so that a view of every book reads one file for each device. It also lists a book that you marked as finished on this device, even with no time on it |

If the totals file is missing or out of date, it is made again from the book files.

The finish-by date, the end point, the dates finished and the removed sessions are in the book's `.orbis` file. See [The .orbis File](orbis-file.md#the-orbis-data-folder).

---

## Reading history limitations

- **It is not exact.** It counts time with the book in front of you and recent input. A pause of a minute counts. A long page read without input for longer than the cut-off counts only up to the cut-off.
- **It does not count reading from before you turned it on.**
- **It does not count reading in print or in another app.**
- **It has no goals for pages or words.** Page numbers exist only in some books, and readers do not think in words.
- **It finds chapters from the book's contents.** In a book whose contents list sections, such as 1.1 and 1.2, each section counts as a chapter.

---

## See also

- [Reading Progress](reading-progress.md): describes the progress indicator and its modes, and your reading speed
- [The .orbis File](orbis-file.md): describes a book's reading data
- [Library Dashboards](library-dashboards.md): describes dashboards and widgets
- [Settings Reference](settings-reference.md#reading-history): lists the reading history settings
- [Command Reference](command-reference.md): lists the reading history commands
