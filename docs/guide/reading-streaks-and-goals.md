# Reading Streaks and Goals

← [User Guide](README.md)

---

## Overview

Reading streaks and goals tracks how long you read and listen each day, in every book and on every device. It also tracks the books that you finish. From that tracking it shows your streaks, and you can set goals.

- **Tracking.** Your time reading and listening, the pages and chapters that you read and the books that you finish. See [What counts as reading](#what-counts-as-reading).
- **Streaks.** The days in a row that you read and the weeks in a row that you read on enough days. They need no goal, and rest days keep them going. See [Streaks](#streaks).
- **Reading goals.** Reading time a day, a week or a month, a number of chapters and a number of books, each with its own streak. See [Reading goals](#reading-goals).
- **Finish by a date**, for one book, with the estimated minutes a day that you need to read. See [Finish a book by a date](#finish-a-book-by-a-date).
- **Reading lists**, with the Library on. A reading list is the books in a collection, with the date by which you want to read them. See [Reading lists](#reading-lists).

You can see your reading history in the progress indicator, in the reading history view, in a book's reading data and on a Library dashboard. The reading history view also shows your personal bests and a year in review for each year. Reading streaks and goals does not need the Library.

Your history is stored in files in your vault, like the rest of your reading data. Nothing is sent anywhere. See [Where your history is stored](#where-your-history-is-stored).

---

## Turn on reading streaks and goals

Reading streaks and goals is off until you turn it on. To turn it on, do one of these:

- In **Settings → Orbis Reader → Setup**, select **Enable** on **Reading streaks and goals**.
- In **Settings → Orbis Reader → Reading streaks and goals**, turn on **Enable reading streaks and goals**.

The setting is shared with your other devices.

History starts when you turn it on. Reading from before then is not counted.

While it is off, nothing is recorded and none of it shows:

- The progress indicator has no **Today** mode.
- Its commands are not offered, and the ribbon has no **Open reading history** icon.
- The reading data has no **Finish by** or **Finished** row and no **Chapters read** or **Reading sessions** section.
- A Library dashboard does not show its **Reading history** widget.
- Settings shows only the switch on the **Reading streaks and goals** page.

Turning it off does not delete your history. When you turn it on again, it is all there.

---

## What counts as reading

### Time

Reading time counts while the book is in front of you and you are using it:

- The book's tab is the active tab, and Obsidian is not hidden. On a computer, the Obsidian window also has focus.
- There was input within the **Pause when idle** time, 2 minutes by default. A page turn, a scroll, a touch, a key press or a pointer move is input.

While you read, time stops counting when that time passes with no input. It starts again with the next input. So a phone left on the table does not add reading time. **Pause when idle** is set on each device, since a page on a large screen takes longer to read. See [Pause when idle](#pause-when-idle).

While you listen with text-to-speech, the time counts as listening, whether or not there is input. It also counts while another tab or the full-screen audio player covers the book. On iPhone and iPad, the audio pauses when the screen turns off or you switch to another app, so nothing counts then. Time never counts as both reading and listening.

### Listening

Your history always shows reading and listening separately. **Count listening time** sets whether listening also counts toward your streaks and your reading time goals. It is off by default, and it is under **Tracking options** in **Settings → Orbis Reader → Reading streaks and goals**.

- **With it off**, only reading counts toward the reading time goals, the **Today** mode and a day read. So a day on which you only listened does not keep a streak going.
- **With it on**, reading and listening count together.
- **Chapters count either way**, whatever the setting. A chapter that you listen to counts by the same rules as one you read: 80% of it and its end. You can read part of a chapter and listen to the rest.
- **Text counts as it is spoken**, even when its page is not on screen. Text that you skip does not count, unless its page was on screen long enough to read.
- **Books count when you mark them as finished**, however you read them.
- **The view's statistics count both**, whatever the setting. These are the last 30 days, your best day, week and month, the milestones and the year's totals. The longest streaks follow the setting, as the streaks do.

A change applies from today, so the days before it count as they did.

### Pages read

A page is one screen of text. It counts as read only if it was on screen long enough to read its words. That is about 3 seconds for each 100 words, and at least 2 seconds. In **Scrolled mode**, text counts however far you scroll each time, unless you scroll faster than that. Each location in a book counts at most once a day.

While you listen, text also counts as it is spoken. See [Listening](#listening).

A page counts when you leave it. It also counts when you switch to another tab or app, so the last page is kept if your device then closes Obsidian.

So when you follow a link or use **Go to**, the pages that you skipped do not count. When you go back, the page you came from does not count again. Pages that you turn past quickly do not count either.

### Chapters read

A chapter counts as read once you have read at least 80% of it and reached its end, both in the last 30 days. You can do these in either order and on any device. You reach the end when the page that the chapter's text ends on has been on screen for half a second. The chapter counts when you leave the page that completes it.

- **A chapter is an entry in the book's contents with no entries under it.** A part that contains chapters is not a chapter. Nor is an entry shorter than the **Minimum chapter length**. See [Choose which sections count as chapters](#choose-which-sections-count-as-chapters).
- **A chapter that you read over two days counts on the second day.** Going straight to a chapter's last page does not count the chapter.
- **Reading on another device counts once it has synced** and you open the book again.
- **A chapter that counted does not count again for 7 days.** After that, reading it again counts it again.
- **A very short chapter, under about 500 words, counts only if you read it in one go.** Read it on one device, without closing the book.
- **A book with no contents has no chapters.** Its time still counts.

### Choose which sections count as chapters

Some books list short sections in their contents, such as a dedication or a copyright page. To choose how long a section must be to count as a chapter:

1. Go to **Settings → Orbis Reader → Reading streaks and goals**.
2. Under **Reading goals**, select a **Minimum chapter length**, from **100 words** to **3,000 words**. The default is **100 words**.

To count every section, select **Any length**. Pages with only a heading, such as *PART II*, then count too.

- **The setting applies to every book** and is shared with your other devices.
- **A change applies from now on.** Chapters that already counted still count. Short chapters that you read before the change do not.
- **You can mark any section as read**, whatever its length.

### Mark a chapter as read

Some chapters that you read do not count, such as one below the minimum length, one whose notes you skipped or one that you read in print. To count a chapter yourself:

1. Go to a page in the chapter.
2. Run **Mark chapter as read** from the command palette. A notice names the chapter.

To take the mark off, run the command again in the same chapter within 7 days.

To mark several chapters at once, or for an earlier day, use the book's reading data. The book does not need to be open:

1. Run **Show reading data for this book**.
2. On the **Finished** row, select **Mark as finished**.
3. Enter the **Date** that you read the chapters.
4. Select **Chapters**, then select each chapter.
5. Select **Save**.

- **The chapter counts on the date that you mark it for**, toward your goals and **Chapters read**. The command marks it for today. A mark adds no reading time and no words.
- **A chapter that already counted in the last 7 days is not marked.** The notice says so. In the dialog, a chapter that counted within 7 days before or after the date shows **Read** or **Marked as read** with that date, and you cannot select it. **Read** means that it counted from your reading or listening.
- **An earlier date can change past goals.** If the chapter meets a goal for that day, week or month, the goal's streak and hit rate change too.
- **In a book whose contents list sections**, the command marks the section that you are in.
- **The mark shows in the book's reading data**, under **Chapters read**. To remove it, expand the section and select **×** beside the chapter. It also shows under **Sessions by day**. See [Remove a session](#remove-a-session).

### Days

A day is the date on the device that you read with. Reading that goes past midnight counts on each day for the time on that day.

A **day read** is a day with at least 1 minute of reading. While **Count listening time** is on, listening counts toward the minute too. The streaks count days read.

---

## Streaks

Streaks show how steadily you read. They need no goal. The reading history view shows them under **Streaks**. The longest that you have had are under **Personal bests**.

### The daily streak

The daily streak is the days in a row that are days read. See [Days](#days).

- **Today adds to it once it is a day read.** Until then, today does not break it, and the streak counts to yesterday.
- **A rest day that you don't read is passed over.** It neither adds to the streak nor breaks it. A rest day that you read adds to it. See [Rest days](#rest-days).

### The weekly streak

The weekly streak is the weeks in a row in which you read on enough days. **Weekly streak minimum active days**, under **Streaks** in **Settings → Orbis Reader → Reading streaks and goals**, sets how many. You can select 1 to 7 days a week. The default is 5. To turn the weekly streak off, select **No weekly streak**.

- **Marked rest days keep the streak but never add to it.** With a minimum of 5 days, a week with 4 days read and 1 marked rest day is passed over. It neither adds to the streak nor breaks it. A marked day that you read counts as a day read.
- **Daily streak rest days do not count toward it.** If you never read at weekends and select 5 days a week, the 5 days are the weekdays.
- **This week does not break it until the week ends.** The view shows the days that you have read so far, such as **3 of 5 days this week**.

Weeks start on the **First day of the week**. See [The first day of the week](#the-first-day-of-the-week).

### Rest days

A rest day keeps your streaks going on a day that you don't read. There are two kinds:

- **Daily streak rest days** are the days of the week that you usually don't read, such as Saturday and Sunday.
- **Marked rest days** are dates, such as a day off sick or a trip ahead.

| Rest day | Daily streak and a daily goal's streak | Weekly streak |
|---|---|---|
| **Daily streak rest days** | Passed over on a day that you don't read | Not counted |
| **Marked rest days** | Passed over on a day that you don't read | The week is passed over if its days read and marked rest days together reach the minimum |

Rest days never change a weekly, monthly or yearly goal. A 5-hour weekly goal still needs 5 hours in a week with rest days.

### Choose your usual rest days

1. Go to **Settings → Orbis Reader → Reading streaks and goals**.
2. Under **Streaks**, select **Choose** on **Daily streak rest days**.
3. Check the days that you usually don't read.
4. Select **Save**.

The row shows the days that you chose, such as **Saturday and Sunday**. A change applies from today, so your past streaks do not change.

### Mark rest days

To mark today, run **Toggle today as a rest day** from the command palette. To unmark today, run it again.

To mark other days, or to unmark them:

1. Run **Mark rest days** from the command palette.
2. Under **First day** and **Last day**, select the dates.
3. Select **Mark**, or select **Unmark** to take the marks off.
4. Select **Done**.

The dialog stays open after each change, so you can mark more days before you select **Done**. Below the dates, it lists the days marked from 30 days ago to a year ahead, each with **Unmark**.

You can also open the dialog in these ways:

- In the reading history view, select **Mark rest days** under **Streaks**.
- In **Settings → Orbis Reader → Reading streaks and goals**, select **Choose** on **Mark rest days**.

To mark one day, you can also use the year calendar. Select its month, select the day, then turn on **Rest day**. See [Year in review](#year-in-review).

Some things to know:

- **You can mark any day up to a year ahead.** One change can cover up to a year of days.
- **Marking a past day changes your past streaks**, because that day is now a rest day.
- **Unmark changes only the days that are marked.** The days of the week that you chose stay rest days.
- **Marked rest days are shared with your other devices.** If two devices change the same day, the later change counts.

---

## Reading goals

### Set a goal

Go to **Settings → Orbis Reader → Reading streaks and goals**. Under **Reading goals**, select a value for each goal that you want. **No goal** is the default for each.

| Goal | Choices | What it counts |
|---|---|---|
| **Daily** | 5 to 120 minutes | Reading time each day |
| **Weekly** | 30 minutes to 14 hours | Reading time each week |
| **Monthly** | 2 to 50 hours | Reading time each calendar month |
| **Finished chapters** | 1 to 10 a day, 1 to 30 a week or 5 to 100 a month | Chapters that you finish, in any book. See [Chapters read](#chapters-read) |
| **Finished books** | 1 to 5 a week, 1 to 12 a month or 5 to 100 a year | Books that you mark as finished. A book finished twice counts twice. See [Finished books](#finished-books) |

Each goal counts every book and device. Reading time counts listening too while **Count listening time** is on. See [Listening](#listening).

**Finished chapters** and **Finished books** each have a number and a period, such as 12 books a year. You can have one chapters goal and one books goal at a time.

### A change applies from today

A change to a goal applies from today. A day before the change keeps the goal it had, so changing a goal does not change your streak. A week, a month or a year is judged by the goal on its last day. So a weekly goal that you raise on a Wednesday is the goal for that whole week.

The same is true of **Count listening time**, **Weekly streak minimum active days** and **Daily streak rest days**. **First day of the week** is the exception. See [The first day of the week](#the-first-day-of-the-week).

### The first day of the week

**First day of the week** sets where a week starts, for the weekly streak and the weekly goals. It is under **Tracking options**. Its default shows the first day for Obsidian's language, such as **Language default (Sunday)**. You can select **Sunday**, **Monday** or **Saturday** instead.

Changing it regroups your history into the new weeks. It does not change any file.

### Each goal's streak and hit rate

In the reading history view, each goal is followed by its streak and its hit rate. Both are named for the goal, such as **Daily reading goal streak** and **Daily reading goal met**.

- **The streak** is the periods in a row that you met the goal, such as the days in a row for a daily goal. The longest shows beside it when it is longer. The daily streak under **Streaks** is different, since it counts the days that you read at all.
- **The hit rate** is how often you met the goal recently, such as **9 of the last 12 weeks**. It shows once two periods have counted, such as two days for a daily goal.

| Goal | The hit rate looks back over |
|---|---|
| Daily | The last 30 days |
| Weekly | The last 12 weeks |
| Monthly | The last 12 months |
| Yearly | The last 5 years |

- **Only the periods with the goal count.** A goal set today starts at 0. A goal that you stop and set again starts over.
- **The period going on does not break the streak.** Until you meet this week's goal, the streak counts to last week. The period going on is not in the hit rate until it ends.
- **For a daily goal, a rest day that misses the goal is passed over.** It is left out of the hit rate too. A rest day that meets the goal counts as met.
- **For a weekly, monthly or yearly goal, rest days change nothing.**

### Goal notices

When you meet a goal, a notice is displayed, such as **Daily reading goal met.** with your minutes today or **Weekly reading goal met.** with your time this week. Each goal's notice shows once in each period, on the device whose reading met the goal. It stays for 10 seconds. A books goal's notice shows on the device where you marked the book as finished.

A goal that was met another way, such as by reading on another device or by lowering the goal, shows no notice. If you remove a session or change the goal and then meet it again in the same period, the notice does not show again.

### Milestones

A notice also shows once when your reading reaches a milestone, such as **You’ve read for 100 hours.**

| Milestone | When |
|---|---|
| Hours | 10, 50, 100, 250, 500 and 1,000 hours of reading and listening |
| Words | 100,000 words, 1 million, then each million after that |
| Books | 10, 25, 50 and 100 books marked as finished |

Like a goal's notice, a milestone's notice shows on the device whose reading reached it.

To stop the notices, turn off **Notices for goals and milestones** in **Settings → Orbis Reader → Reading streaks and goals**. It also stops the notices for a finish-by date and a reading list. The progress indicator still shows ✓ when you meet a goal.

---

## Today in the progress indicator

The **Today** mode shows your minutes today. With a daily goal, it shows them against the goal. With no daily goal, it shows the week against a weekly goal, or the month against a monthly goal. It is in the progress indicator's cycle while Reading streaks and goals is on.

| Example | What it means |
|---|---|
| `⏱ 12 min today` | You read for 12 minutes today, with no reading time goal set |
| `⏱ 12 of 30 min today` | You read for 12 minutes today, and the daily goal is 30 |
| `⏱ 34 of 30 min today ✓` | You met the goal |
| `⏱ 22 of 30 min · 📑 ~6m` | You are within 15 minutes of the goal, and the chapter ends in about 6 minutes. A chapter end near the goal is a good place to stop |
| `⏱ 1 h 40 of 3 h this week` | With no daily goal, your time this week against the weekly goal, with ✓ once you meet it |
| `⏱ 6 h 20 of 20 h this month` | With only a monthly goal, your time this month against it, with ✓ once you meet it |

Listening counts only while **Count listening time** is on. So with it off, a day on which you only listened shows `⏱ 0 min today`.

The chapter end shows only for the daily goal, when your reading speed for the book is known and the chapter ends in less than an hour.

Today counts every book and device. It updates as you read.

To remove **Today** from the cycle, uncheck **⏱ Today** in **Settings → Orbis Reader → Reading behavior → Reading progress indicator**. See [Reading Progress](reading-progress.md#progress-modes).

---

## The reading history view

To open the reading history view, do one of these:

- Select **Open reading history** on the ribbon. Its icon is a calendar with a clock.
- Run **Open reading history** from the command palette.
- In a book's reading data, select **Open reading history** in **Reading sessions**.

It opens in a tab. You can move the tab to a sidebar.

On a phone with Obsidian 1.16 or later, you can add a button to the bottom bar. See [Add Orbis to a phone's bottom bar](command-reference.md#add-orbis-to-a-phones-bottom-bar).

| Section | What it shows |
|---|---|
| **Today** | Your **Reading** today. If you listened, **Listening** follows. While **Count listening time** is on, **Total time** adds the two. While it is off, **Listening** says *doesn't count toward reading time goals* |
| **Streaks** | **Daily streak** and **Weekly streak**. The weekly streak also shows this week's days so far, such as **3 of 5 days this week**. Below them, **Mark rest days** opens the dialog. See [Streaks](#streaks) |
| **Reading goals** | Each goal that you set, with its period's total against it and **✓ met** once you meet it, such as **1 of 1 chapter ✓ met**. When you pass a goal, the total shows alone, with the goal after it, such as **2 chapters ✓ goal of 1 met**. Under each, its streak, such as **Daily reading goal streak**, with the longest when it is longer. Then its hit rate, such as **Daily reading goal met**, once two periods have counted. Shown while a goal is set. See [Each goal's streak and hit rate](#each-goals-streak-and-hit-rate) |
| **Finish by** | Each book with a finish-by date, the soonest date first. Each shows where its goal stands, such as `18 min a day to Jan 31 · On track`. A book stays until you clear its date. Once you reach its end point, it stays until the date passes. Select a book to open it. Select **Change** to change its date or end point, or to clear it. See [Finish a book by a date](#finish-a-book-by-a-date) |
| **Last 30 days** | A bar for each day, with reading and listening apart and a line at the daily goal if one is set. A rest day's bar stands on a faint column. Below it, **Days read** and **Total time** |
| **Recently read** | Up to 10 books, the most recently read first, each with its time and the date you last read it. Select a book to open it |
| **Finished this year** | The books that you marked as finished this year, the latest first, each with its date. Select a book to open it |
| **Reading lists** | With the Library on, each reading list with the books read and the date. See [Reading lists](#reading-lists) |
| **Personal bests** | **Longest daily streak** and **Longest weekly streak**, your **Best day**, **Best week** and **Best month** in time, the **Most chapters in a day** and the **Most books in a year**, each with when it was. A tie keeps the earlier best |
| **Year in review** | A year to choose, this year first. Below it, the year calendar and the year's totals. See [Year in review](#year-in-review) |

Book titles are in the link color. Selecting a book opens it in a new tab, or goes to its tab if it is open already.

The view updates as you read and when reading from another device syncs.

Before you have read anything, the view shows only your reading goals, finish-by dates and reading lists. Each goal starts at 0.

### Year in review

Select a year from the list. You can choose any year since the first year that you read.

The year calendar has a row for each month and a square for each day. The more you read on a day, the darker its square, in your accent color. The days still to come are outlines. The key below the calendar explains the shades and marks.

| Shade | Time that day |
|---|---|
| Gray | Under 1 minute |
| Light | 1 to 15 minutes |
| Middle | 15 to 30 minutes |
| Dark | 30 minutes to 1 hour |
| Darkest | 1 hour or more |

A rest day has a mark, a circle for a daily streak rest day and a square for a day that you marked. Rest days after today also show.

A circle stays on a day that was a daily streak rest day at the time, even if you change the setting later. That day still counts as a rest day in your streaks.

To see one month, select its row in the calendar. The **Reading calendar** dialog opens:

- **At the top** is the month. Select **‹** or **›** to go to another one. Below it are the month's reading time and the number of days that you read.
- **Each day** has the same shade and mark as in the year calendar. The selected day has an outline.
- **With the keyboard**, press Tab to move from day to day and Enter to select one. The arrow keys select days as they move, and continue into the next or previous month. On the selected day, press Enter or Space to turn **Rest day** on or off.
- **Rest day** shows whether the selected day is a rest day. Turn it on or off to mark or unmark the day. You can't change a daily streak rest day here. Change those in Settings.

Below the calendar are the year's **Total time**, **Days read**, **Longest daily streak**, **Books finished**, **Chapters read** and **Words read**. Then come the **Best week** and the **Most-read book**, each with its time. Select the most-read book to open it.

---

## Finish a book by a date

A finish-by goal is the date by which you want to finish a book. The book's reading data and the reading history view show the estimated minutes a day that you need to read to finish by that date, based on your reading speed for the book.

### Set a finish-by date

1. Open the book.
2. In the **More options** menu, select **Set a finish-by date**. Or run **Set a finish-by date for this book**.
3. Under **Date**, select the date.
4. Optional: Under **End point**, select the last chapter that you want to read.
5. Select **Save**.

You can also set a date from the book's reading data. Select **Set a date** on its **Finish by** row. See [In the book's reading data](#in-the-books-reading-data).

**End point** is **End of the book** at first. Most books end with an index, notes or other back matter that you may not read. Select the last chapter to leave them out, so that the minutes a day are not too high. You can also select an earlier chapter if you mean to read only part of the book.

To change the date or the end point, do the same steps. Or select **Change** beside the book in the reading history view's **Finish by** section. To remove the goal, open the dialog and select **Clear**.

The finish-by date is stored with the book, so it is shared with your other devices. Each book can have one finish-by date.

### The minutes a day

The minutes a day, such as `18 min a day to Jan 31`, are the words left to the end point, at your reading speed for the book, spread over the days left. The days left include today and the finish-by day. The minutes are rounded up, so if you read them each day you finish on time.

Your reading speed for each book takes a few minutes of reading to learn, 8 pages. Until then, the reading data and the reading history view show **Gathering data…**. See [Reading speed](reading-progress.md#reading-speed-wpm).

The year shows only when the date is not this year.

### On track or behind

The reading data and the reading history view show **On track** or **Behind** beside the minutes a day. It compares the minutes a day that the goal needs with your average on the book, days without reading included.

The average starts on the day that you set or change the date. On that day it counts only that day's reading. After a week it covers the last 7 days. So a goal set today is on track once you read its minutes today.

### Reaching the end point

You reach the end point when you read the page that its text ends on and then leave it. A notice shows **Finish-by goal reached.** **Notices for goals and milestones** turns it off. The notice also has a **Mark as finished** button. See [Finished books](#finished-books).

Marking the book as finished also reaches the goal, unless the date that you enter is before the day you set it.

Going to the end of the book without reading it does not reach the end point.

When you set a new date or a new end point, the goal starts again. If the date passes first, set a new date or clear the goal.

---

## Finished books

Orbis Reader records the dates that you finish each book. These count toward the **Finished books** goal and show under **Finished this year** in the reading history view.

Reaching the last page does not mark a book finished, because most books end with back matter that you may not read. Mark it yourself in one of these ways:

- **At the end.** When you read the page that the book's text ends on and then leave it, a notice shows **You reached the end.** Select **Mark as finished** in the notice. With a finish-by goal, the notice shows at its end point instead. In Pocket mode, it shows when you unlock the controls.
- **From the More options menu.** In the book's **More options** menu, select **Mark as finished**. It shows only while the Library is off. With the Library on, select **Set reading status** and then **read**.
- **From the command palette.** Open the book and run **Mark this book finished**.
- **From the reading data.** On the book's **Finished** row, select **Mark as finished**. Enter the **Date** that you finished the book, keep **Whole book** selected and select **Save**. This is the way to add an earlier date.
- **From the Library.** Mark the book **read** in the Library. See [With the Library](#with-the-library).

The notice at the end shows once each time you open the book. It does not show if you marked the book as finished today.

Each time you mark a book as finished, a date is added. It is today's, unless you enter another in the reading data. Marking the whole book does not mark its chapters, and marking every chapter does not finish the book. If you read a book again and mark it as finished again, it has two dates, and counts twice. A book can have one date a day.

### Remove a date

1. Run **Show reading data for this book**.
2. On the **Finished** row, select **×** beside the date.
3. In the **Remove this date?** dialog, select **Remove**.

The book no longer counts as finished on that date, on any device. The Library's reading status does not change.

### With the Library

With the Library on and a title note for the book, the two stay in step:

- Marking the book as finished sets the note's reading status to **read**. If **Date read** is empty, it also sets that to the date that you finished the book.
- If the note's status is **reading** and you read the book for a minute or more after the date that you enter, or finished it on a later date, the note does not change. Orbis Reader takes the date as an earlier time that you read the book.
- Marking the note **read** in the Library adds today's date to the book's finished dates. This works from the Library's status menu and from **Set reading status**. A status that you type into the note's properties is not counted.

Changing the status from **read** to another status does not remove a finished date. Removing a finished date does not change the status.

**Date read** keeps the first time that you finished the book. The reading history view counts every time. So a book that you read again this year shows under **Finished this year** in the view. A Library collection by **Date read** still shows it in the year you first finished it.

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

The **Reading goal** tab shows while Reading streaks and goals is on. To remove the goal, select **Clear** on the tab, then **Save**.

### What counts

A book counts when its title note's reading status is **read** and its **Date read** is from the first day to the finish-by date. A print book with no file counts too, once you mark it read.

The list is the books in the collection now. If you change the collection's filters, or a book's properties no longer match them, the list changes.

Marking a book as finished sets **Date read** only if the note has none. If you read a book again, change its **Date read** for it to count.

### Where it shows

- In the reading history view, under **Reading lists**, such as `3 of 5 read · 2 left by Jun 30`. Once every book is read, it shows ✓.
- Under the heading of a dashboard widget that shows the collection's titles.
- A notice, **Reading list goal met**, shows once when you mark the last book **read** on or before the date. **Notices for goals and milestones** turns it off. A status that you type into the note's properties shows no notice.

---

## In the book's reading data

While Reading streaks and goals is on, a book's reading data shows two rows at the top, below the reading speed. Under **Reading activity** are the **Chapters read** and **Reading sessions** sections. To open the reading data, run **Show reading data for this book**. See [The .orbis File](orbis-file.md).

| Row | What it shows |
|---|---|
| **Finish by** | The date and where the goal stands, such as `Jan 31 · 18 min a day · On track`. **On track** or **Behind** compares the minutes a day that the goal needs with your average on this book since you set the date, over the last 7 days at most. Below them are the end point, when it is not the end of the book, the words left and that average. **Change** opens the dialog, where you can also clear the goal. With no date, it shows **Not set** and **Set a date** |
| **Finished** | The dates that you marked the book as finished, each with **×** to remove it, or **Not yet**. **Mark as finished** marks the book or some of its chapters, today or on an earlier day. See [Finished books](#finished-books) |

**Chapters read** shows how many of the book's chapters you have read, such as `3 of 24`. Expand it to see each chapter's name and the date it last counted. To open the book at a chapter, select it. A chapter that you marked yourself has **×** to remove the mark.

The section counts each chapter once, however often you read it. The total leaves out entries shorter than the **Minimum chapter length**, unless they have already counted or you marked them. If the book has not been indexed yet, only the number you have read shows.

**Reading sessions** is below **Chapters read**. It shows your time in the book, with the number of sessions beside its name.

| Part | What it shows |
|---|---|
| **This book** | Your **Reading** and **Listening** in this book and the **Words read** |
| **Devices** | Your total time in this book on each device. Your time in the last 30 days follows if it is different. Shown when more than one device has read the book |
| **Sessions by day** | Every day that you read the book, newest first, with its time, the chapters that you finished and your listening. Select a day to see its sessions. Each shows its time and length, then the names of the chapters you finished, then its listening and locations. The device shows when more than one device has read the book. A chapter that you marked yourself shows **Marked as read** in place of a length. To remove a session or a mark, select **×** beside it |

Below the days, **Open reading history** opens the reading history view of all your reading.

The book is not open here, so the words left are an estimate, from where you last read on any device. The progress indicator in the open book is exact.

Every session counts, however short. A session under a minute shows **under 1 min**. Times are rounded down to the minute, so a day's sessions can add up to a minute less than its total.

A session is marked when playback ran for 30 minutes or more after your last input, such as *Listening, no input for 3 h*. It may have kept playing after you stopped listening. Its day shows the mark too, so you can see which day to open. You can remove the session, see [Remove a session](#remove-a-session).

### Remove a session

1. In **Reading sessions**, under **Sessions by day**, select the session's day.
2. Select **×** beside the session.
3. In the **Remove this session?** dialog, select **Remove**.

The day stays open, so you can remove another session.

For a chapter that you marked as read, the dialog is **Remove this mark?** instead.

The session's time comes out of your totals on every device. Another device's totals change once it has the book's synced reading data.

---

## On a Library dashboard

A dashboard can show the reading history view's panel, or only the parts of it that you choose. Add a widget and set **Shows** to **Reading history**. See [Add a widget to a dashboard](library-dashboards.md#add-a-widget-to-a-dashboard).

**Reading history** is offered only while Reading streaks and goals is on. The widget uses no collection. While Reading streaks and goals is off, the widget shows nothing, and it comes back when you turn Reading streaks and goals on again.

### Choose the parts it shows

A new widget shows every part. To show only some of them:

1. In the widget's settings, select the **Properties** tab.
2. Turn off each part that you don't want. At least one stays on.
3. Select **Save**.

The parts are **Today**, **Streaks**, **Reading goals**, **Finish by**, **Last 30 days**, **Recently read**, **Finished this year**, **Reading lists**, **Personal bests** and **Year in review**. They always show in that order. To arrange them another way, add a widget for each and move the widgets.

A part with nothing to show is left out, such as **Reading goals** with no goal set. Each widget has its own choice. **Open reading history** always shows every part.

---

## In your daily note

Orbis Reader can write each day's reading to that day's daily note, with a line for each book. It is off by default.

1. Make sure the **Daily notes** core plugin is on, in **Settings → Core plugins**.
2. Go to **Settings → Orbis Reader → Reading streaks and goals**.
3. Under **Tracking options**, turn on **Add reading time to the daily note**.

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

## Pause when idle

**Pause when idle** is how long time counts after your last input. It is in **Settings → Orbis Reader → Reading streaks and goals**, under **Tracking options**.

The choices go from 30 seconds to 3 minutes, in steps of 15 seconds. The default is 2 minutes.

- If you read slowly, or a page has a lot of text, select a longer time. Then a long page counts in full.
- If you often leave the book open while you do something else, select a shorter one.

It is set on each device, because how long a page takes depends on how much text fits on the screen.

---

## On more than one device

Your totals add up the reading from every device that syncs the vault. Each device writes only its own files, so two devices never write the same file.

The other devices count only while **Use this vault on more than one device** is on, in **Settings → Orbis Reader → Devices**. With it off, only this device's reading counts.

### Shared with your other devices

- **Enable reading streaks and goals**
- Every goal, with the goals that you had before
- **Daily streak rest days**, **Weekly streak minimum active days** and **Count listening time**
- The rest days that you mark. If two devices change the same day, the later change counts
- **First day of the week**
- **Notices for goals and milestones**
- **Add reading time to the daily note**
- Each book's finish-by date and end point
- The dates that you finished each book
- The sessions that you removed
- Your history

### Set on each device

- **Pause when idle**
- Which progress mode the indicator shows, and the **⏱ Today** switch

See [Sync and Devices](sync-and-devices.md).

---

## Where your history is stored

| File | Where | What it contains |
|---|---|---|
| `<book>.history.<deviceId>.json` | In the `!orbis-data` folder beside the book | One device's history of the book, with its sessions for each day |
| `orbis-history.<deviceId>.json` | In `!orbis-data/sync`, or your **Vault folder for configuration files** | One device's totals for every book, by day, so that a view of every book reads one file for each device. It also lists a book that you marked as finished on this device, even with no time on it |
| `orbis-rest-days.<deviceId>.json` | In the same folder as the totals | The days that one device marked or unmarked as rest days, each with when. The latest change to a day, from any device, counts |

If the totals file is missing or out of date, it is made again from the book files.

The finish-by date, the end point, the dates finished and the removed sessions are in the book's `.orbis` file. See [The .orbis File](orbis-file.md#the-orbis-data-folder).

---

## Limitations

- **It is not exact.** It counts time with the book in front of you and recent input. A pause of a minute counts. A long page read without input for longer than **Pause when idle** counts only up to that time.
- **It does not count reading from before you turned it on.**
- **It does not count reading in print or in another app.** You can [mark a chapter as read](#mark-a-chapter-as-read) or mark the book as finished.
- **It has no goals for pages or words.** Page numbers exist only in some books, and readers do not think in words.
- **It finds chapters from the book's contents.** In a book whose contents list sections, such as 1.1 and 1.2, each section counts as a chapter.

---

## See also

- [Reading Progress](reading-progress.md): describes the progress indicator and its modes, and your reading speed
- [The .orbis File](orbis-file.md): describes a book's reading data
- [Library Dashboards](library-dashboards.md): describes dashboards and widgets
- [Settings Reference](settings-reference.md#reading-streaks-and-goals): lists the Reading streaks and goals settings
- [Command Reference](command-reference.md): lists the Reading streaks and goals commands
