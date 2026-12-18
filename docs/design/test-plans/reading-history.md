# Test plan — Reading history

← [Design Docs](../README.md)

Reading history. It covers the switch and its settings page, what counts as reading, the daily goal with the **Today** mode and its notice, the reading history view, a finish-by date with the **Finish by** mode, reading lists, the **Reading history** section of the reading data with session removal, the Library's **Reading history** widget, turning it off and two devices. What a user sees is in the guide, [Reading History](../../guide/reading-history.md), and the design is [Reading history](../reading-history.md).

**Not here.** The progress indicator's other modes are on [Reading a book](reading-a-book.md). Read-aloud itself is on [Listening](listening.md), dashboards and widgets in general are on [Library dashboards](library-dashboards.md), and how a book's files reach another device is on [Sync](sync.md). Each belongs to its own page.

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

The steps build one history in order, so run the page from the top. Several steps need minutes of reading. Read the book's text at your own pace, turning pages as you finish them.

---
## Setup

- [ ] `once` Close every book. Delete every file in `fixtures/!orbis-data` whose name starts with `annotation-workhorse.epub.history.`, and every `orbis-history.*.json` in `!orbis-data/sync`. Open `fixtures/!orbis-data/annotation-workhorse.epub.orbis` as text and check that it has no `finishBy`, `finishAt`, `finishReached` or `historyRemoved`.

- [ ] `once` In **Settings → Orbis Reader → Reading history**, only **Enable reading history** shows, off. **Reading behavior → Reading progress indicator** has no **⏱ Today** or **🏁 Finish by** row.

- [ ] `desktop` Open `annotation-workhorse.epub`. Select the progress indicator until it is blank, then once more. No mode starts with ⏱ or 🏁. The command palette offers neither **Open reading history** nor **Set a finish-by date for this book**. Close the book.

- [ ] `once` Open **Setup**. **Reading history** shows **Enable**. Select it. It reads **Ready**, and the count goes up by one.

- [ ] `once` The **Reading history** page now shows **Goals**, with **Minutes a day** on **No goal** and **Notice when a goal is met** on. Under **On this device**, **Idle cut-off** reads **2 minutes (default)**.

- [ ] `once` In **Settings → Orbis Reader → Devices**, **Use this vault on more than one device** is on, on every device.

---
## Counting

- [ ] `each` Open `annotation-workhorse.epub`. Read the page on screen for 30 seconds, then turn the page. Read that page for 30 seconds and close the book. `fixtures/!orbis-data` has `annotation-workhorse.epub.history.` followed by this device's ID and `.json`. It has one session today, with `readSec` of 50 or more and two or more locations in `locs`.

- [ ] `each` `!orbis-data/sync` has `orbis-history.` followed by this device's ID and `.json`. Its `books` has `fixtures/annotation-workhorse.epub`, with the same `readSec` as the history file.

- [ ] `once` Open the book. Go to the start of **THE FIRST LANTERN** from the Navigator. Note the location in the progress indicator. Read for 30 seconds. Open **Go to**, go to location 80 and read for 30 seconds. Select the floating back button (←). Close the book. The history file's newest session lists the locations read near both places, and none between them.

- [ ] `desktop` Open the book and run **Open reading history**. Note **Reading** under **Today**. Select the book's tab, then switch to another app for 3 minutes. Come back and look at the view. **Reading** has gone up by less than a minute.

- [ ] `mobile` Open the book and read one page. Put the device down, screen on, for 5 minutes. Then run **Open reading history**. **Reading** under **Today** has gone up by about 2 minutes, the idle cut-off, and no more.

- [ ] `mobile` Open the book and start listening from the **Listen** button. Lock the screen for 3 minutes, unlock it and stop listening. In the reading history view, **Today** shows **Listening** of 2 minutes or more.

---
## The daily goal and Today

- [ ] `once` In **Settings → Orbis Reader → Reading history**, set **Minutes a day** to a goal a few minutes above today's total in the reading history view, such as **10 minutes** or **15 minutes**.

- [ ] `each` Open the book. Select the progress indicator until it starts with ⏱. It reads `⏱ N of G min today`, with N today's minutes on every device and G the goal. With a screen reader, it is read as *N of G minutes read today*.

- [ ] `once` The Stats tab shows **Estimated reading speed**, not **Gathering data…**. With the goal 15 minutes or less away, the indicator reads `⏱ N of G min · 📑 ~Xm`, with the time to the end of the chapter. If the chapter end is an hour or more away, it reads as before.

- [ ] `each` Read until the goal is met. The Notice **Daily reading goal met.** shows, with the minutes today. The indicator reads `⏱ N of G min today ✓`. Read 2 more minutes. No second Notice shows.

- [ ] `once` On a second device with the book open, the indicator shows ✓ once the vault has synced. No Notice shows on that device.

- [ ] `once` In **Reading behavior → Reading progress indicator**, **⏱ Today** and **🏁 Finish by** follow the six modes, both checked. Uncheck **⏱ Today**. In the book, no mode starts with ⏱. Check it again.

---
## More goals

- [ ] `once` In **Settings → Orbis Reader → Reading history**, **Goals** has **Minutes a day**, **Minutes a week**, **Minutes a month**, **Minutes a year**, **Days read a week**, **Chapters a day**, **First day of the week** and **Notice when a goal is met**. **Listening goals** has **Listening a day** to **Listening a year**. **Minutes a week** offers **30 minutes** to **14 hours**, with **1 h 30 min** among them.

- [ ] `once` **Daily streak** shows only while **Minutes a day**, **Listening a day** or **Chapters a day** has a goal. It has **One missed day a week**, then **Rest days** with a switch for each day, starting at the week's first day. Set **First day of the week** to **Monday**. The rest days start at **Monday**. Set it back to **The default for your language**.

- [ ] `once` Set **Minutes a day** to **No goal** and **Minutes a week** to a goal a little above this week's total. In the book, the ⏱ mode reads `⏱ T of G this week`, with hours as `1 h 40` and minutes as `40 min`. Read until it is met. The Notice **Weekly reading goal met.** shows with the week's time, and the mode ends with ✓.

- [ ] `once` Set **Days read a week** to **1 day**. No Notice shows, since the week has a day read already. In the reading history view, **Goals** lists **Weekly goal** and **Days read this week**, each with **✓ met** and a **Streak** row.

- [ ] `mobile` Set **Listening a day** to **5 minutes**. Listen with read-aloud for 5 minutes. The Notice **Daily listening goal met.** shows. **Minutes a week** has gone up by the same time.

- [ ] `once` Set **Minutes a day** to **5 minutes** and check today's weekday under **Rest days**. The view's daily streak is the same as before. Uncheck it. Then set every goal back to **No goal** and turn **One missed day a week** off.

---
## Chapters read

- [ ] `once` In **Settings → Orbis Reader → Reading history**, **Chapters a day** offers **1 chapter** to **10 chapters**. Set it to **1 chapter**.

- [ ] `desktop` Open the book. From the Navigator, go to **THE LONG WINTER**. Read each page for 20 seconds and turn it, to the start of **A LETTER ARRIVES**. The Notice **Daily chapters goal met. 1 read today.** shows.

- [ ] `once` Run **Open reading history**. **Goals** lists **Chapters today** with **1 of 1 chapters** and **✓ met**, then its **Streak**.

- [ ] `once` Run **Show reading data for this book**. Under **Reading history**, **This book** shows **Chapters read** with **1**. The newest session ends with **1 chapter read**.

- [ ] `once` From the Navigator, go to **SPRING TIDES** and turn back a page, to the end of **THE BELL TOWER**. Read it for 20 seconds and turn the page. **Chapters read** is still **1**.

- [ ] `once` Set **Chapters a day** to **No goal**.

---
## The reading history view

- [ ] `each` Run **Open reading history**. A tab named **Reading history** opens. **Today** shows **Read today**, then **Reading**. **Goals** shows **Daily goal** with **✓ met** after its minutes, then **Streak** of at least **1 day**, with *longest* after it.

- [ ] `each` **Last 30 days** has a bar for today, with a line at the goal's height, and a tooltip when you hover over the bar or touch it. Below it are **Days read** and **Time in all**. **Recent books** lists **Annotation Workhorse** with its time and today's date. Select it. The book opens.

- [ ] `desktop` Drag the **Reading history** tab into the right sidebar. Read for a minute in the book. The view's minutes go up without being opened again. Press Tab to move to the book in **Recent books**. Its focus ring shows.

- [ ] `once` Set **Minutes a day** to **No goal**. The view shows **Days read in a row**, with **Current** and **Longest**, in place of **Goals**. In the book, no mode starts with ⏱. Set the goal back as it was.

---
## Bests and the year

- [ ] `each` In the reading history view, **Personal bests** shows **Most days read in a row** and **Best day**, with today's date if today is your best. **Best week** says *week of* and a date.

- [ ] `each` **Year in review** shows a year list with this year first. Below it, the calendar has a row for each month. Today's square is shaded, and the days after today are outlines. Hover over today's square, or touch it. Its tooltip shows today's date and time.

- [ ] `each` Below the calendar, **Time in all**, **Days read**, **Most days read in a row**, **Books finished**, **Chapters read** and **Words read** show. **Most-read book** shows **Annotation Workhorse** with its time.

- [ ] `once` If the year list has an earlier year, select it. The calendar has no outlined squares and shows that year's days. Press Tab to move to the year list. Its focus ring shows, and the arrow keys choose a year.

- [ ] `desktop` Open the view in the right sidebar. The calendar fits, with 31 squares a row.

- [ ] `once` With a screen reader on, move to the calendar. It reads *Minutes read each day of* the year, with the days read and the time in all.

- [ ] `once` Milestones can't be reached on demand. When one shows, such as **You’ve read for 10 hours in all.**, check it shows on one device only.

---
## The reminder and the daily note

- [ ] `once` In **Settings → Orbis Reader → Reading history**, set **Minutes a day** to **No goal**. **Reminder and daily note** shows **Add a line to the daily note**, and no **Reminder**. Set **Minutes a day** to **120 minutes**. **Reminder** shows, reading **No reminder**.

- [ ] `each` Set **Reminder** to a half hour already past. Switch to another app, then back to Obsidian. The Notice **N minutes left for today’s reading goal.** shows. Switch away and back again. No second notice shows.

- [ ] `mobile` On a phone, set **Reminder** to a time already past on a day the reminder hasn't shown. Put Obsidian in the background and open it again. The reminder shows.

- [ ] `once` If today's daily note exists, rename it, such as to `Today old`. Turn on **Add a line to the daily note**. Open the book, read for a minute and close it. No daily note is created.

- [ ] `once` Run **Open today's daily note**. Open the book, read for a minute and close it. Today's daily note has `## Reading` at the end, with `- Read N min in` and a link to the book. Select the link. The book opens.

- [ ] `once` Read for another minute and close the book. The same line shows the new time. There is still one line for the book.

- [ ] `once` In the note, change the line to `- Finished part one of` and the link. Read and close the book again. Your line stays as you wrote it.

- [ ] `once` Turn off the **Daily notes** core plugin. Read and close the book. The note doesn't change. Turn the core plugin back on.

- [ ] `once` Set **Reminder** to **No reminder**, **Minutes a day** to **No goal**, and turn off **Add a line to the daily note**. Delete the daily note that this test created. If you renamed your own, give it back its name.

---
## A finish-by date

- [ ] `once` Open the book and run **Set a finish-by date for this book**. A dialog titled **Finish by** opens, with **Date** and **End point**. **End point** reads **End of the book** and lists the contents. **Save** is disabled until a date is chosen.

- [ ] `once` Choose a date 10 days from today. Under **End point**, select **THE NIGHT FERRY**. Select **Save**. Select the progress indicator until it starts with 🏁. It reads `🏁 N min a day to <date>`, or `🏁 <date> · Gathering data…` before the pace is known.

- [ ] `once` Run **Show reading data for this book** and expand **Reading history**. **Finish by** shows **Date**, **End point** with **THE NIGHT FERRY**, **Where it stands** and **Words left**. With the pace known, **On track** or **Behind** shows with the average of the last 7 days.

- [ ] `once` In the book, go to the last page of **THE NIGHT FERRY** from the Navigator, read it for 30 seconds and turn the page. The Notice **Finish-by goal reached.** shows with **Mark as finished**. Don't select it. The indicator reads `🏁 <date> ✓`. The reading data shows **Reached on** with today's date and no **Words left**.

- [ ] `once` Run **Set a finish-by date for this book** again. The dialog shows the date and **THE NIGHT FERRY**, with **Clear**. Choose a date one day later and select **Save**. The ✓ is gone. The goal starts again.

- [ ] `once` On a second device with the book open, the 🏁 mode shows the new date once the vault has synced. The reading history view's **Recent books** shows *finish by* and the date after the book's time.

- [ ] `once` In the reading data, select **Clear** under **Finish by**. It shows **No finish-by date.** and **Set a date**. In the book, no mode starts with 🏁.

---
## Finished books

- [ ] `once` In **Settings → Orbis Reader → Reading history**, **Books goals** has **Books a week**, **Books a month** and **Books a year**. Set **Books a week** to **1 book**.

- [ ] `desktop` Close the book and open it again. Go to the last page from the Navigator, read it for 30 seconds and turn back a page. The Notice **You reached the end.** shows with **Mark as finished**. Select it. The Notices **Marked as finished today.** and **Weekly books goal met.** show.

- [ ] `desktop` Run **Mark this book finished**. The Notice **This book is marked as finished today already.** shows. Go to the last page again, read it and turn back a page. No offer shows.

- [ ] `once` Run **Open reading history**. **Goals** lists **Books this week** with **1 of 1 books** and **✓ met**. **Finished this year** lists **Annotation Workhorse** with today's date. Select it. The book opens.

- [ ] `once` Run **Show reading data for this book**. Under **Reading history**, **Finished** lists today's date with **Remove**, and no **Mark as finished**. The book's `.orbis` file has `finished` with today's date.

- [ ] `once` Select **Remove** beside the date. The **Remove this date?** dialog shows. Select **Remove**. **Finished** reads **Not marked as finished yet.** with **Mark as finished**. The reading history view no longer lists the book under **Finished this year**.

- [ ] `once` Turn on the Library. In **Annotation Workhorse**'s title note, set `reading_status` to `reading` in its properties. The book's finished dates don't change. In the book, run **Mark this book finished**. The note's `reading_status` reads `read`.

- [ ] `once` In the reading data, remove today's date again. In the Library, set **Annotation Workhorse**'s status to `reading`, then to `read`. The reading data lists today's date under **Finished** again.

- [ ] `mobile` On a phone, the reading history view lists the book under **Finished this year** once the vault has synced. Open the book there, go to the last page, read it and turn back a page. No offer shows, since it was marked today.

- [ ] `once` Set **Books a week** to **No goal**. Remove today's date from **Finished**. Turn the Library back off and put the note's `reading_status` back to `read`.

---
## Reading lists

- [ ] `once` Turn on the Library. Add `e2e-list` to the tags of **Annotation Workhorse**'s and **First Open**'s title notes. Set **Annotation Workhorse**'s `reading_status` to `reading`. Set **First Open**'s to `read`, with `date_read` today.

- [ ] `once` In **Settings → Orbis Reader → Library**, add a title note collection named **Test list** with the filter **file.tag is e2e-list**. The dialog has a third tab, **Reading goal**. Select it.

- [ ] `once` Enter a **Finish by** date before today and select **Save**. The Notice **Enter a finish-by date on or after the first day.** shows and the dialog stays open. Enter a date a month from now and select **Save**.

- [ ] `once` Run **Open reading history**. **Reading lists** lists **Test list** with **1 of 2 read · 1 left by** and the date.

- [ ] `once` Add a widget showing **Test list**'s titles to a dashboard and open the library. Under the widget's heading, **1 of 2 read · 1 left by** and the date show.

- [ ] `desktop` Open **Annotation Workhorse**, run **Set reading status** and select **Read**. The Notice **Reading list goal met. Test list: 2 books read.** shows. The view reads **2 of 2 read** with **✓ met**, and so does the widget.

- [ ] `once` Set **Annotation Workhorse**'s status to `reading` and back to `read` from the Library. No second notice shows.

- [ ] `mobile` On a phone, the collection dialog's **Reading goal** tab fits the screen, and the date fields open the system's date picker.

- [ ] `once` Edit **Test list**, select **Clear** on **Reading goal**, then **Save**. **Reading lists** goes from the view and the line from the widget. Delete the widget and **Test list**. Take `e2e-list` off both notes, put their `reading_status` back and remove today's finished date from **Annotation Workhorse**'s reading data.

---
## Removing a session

- [ ] `once` In the reading data's **Reading history**, note **Reading** under **This book**. Under **Recent sessions**, each row shows its date and time, its length and the device, and its locations if it read any. Select **Remove** on the newest. The **Remove this session?** dialog says *Its time comes out of the totals on every device.* Select **Remove**.

- [ ] `once` **This book** shows less time, by the session's length, and the session is gone from the list. In the reading history view, **Today** has gone down by the same amount. The book's `.orbis` file has a `historyRemoved` list with one entry. The history file still has the session.

- [ ] `once` On a second device, the reading history view's totals go down by the same amount once the vault has synced.

- [ ] `mobile` On a device that listened under **Counting**, the reading data marks that session *Listening, no input for* and a time, if it played 30 minutes or more past the last touch.

---
## The Library widget

- [ ] `once` In **Settings → Orbis Reader → Library dashboards**, enable the library if it is off. Select **Make a copy** next to **Library**, then **Show widgets** next to the copy and **Add a widget**.

- [ ] `once` In **Shows**, **Reading history** is the last choice. Select it. The **Collection** row goes, and the heading's placeholder reads **Reading history**. The **Properties** and **View** tabs each say *Reading history shows the same panel wherever it is, so there is nothing to set here.* Select **Save**.

- [ ] `each` Open the library and show the copy. A **Reading history** widget shows the same panel as the reading history view. Select **Annotation Workhorse** in it. The book opens.

- [ ] `once` With the library open beside the book, read for a minute. The widget's minutes go up, and the rest of the library does not flash.

---
## Turning it off

- [ ] `once` Turn off **Enable reading history**. The **Reading history** page shows only the switch. The reading history view closes. The library shows no **Reading history** widget and no empty heading. The reading data has no **Reading history** section.

- [ ] `desktop` In the book, no mode starts with ⏱ or 🏁. The palette offers neither reading history command. Read for a minute. The history file does not change.

- [ ] `once` Turn reading history on again. The widget and the section are back. Run **Open reading history**. The history is all there.

---
## On a second device

These steps use two devices with the synced vault open, the Mac and Android, unless a step says otherwise.

- [ ] `once` Read 2 minutes on the Mac and 2 minutes on Android. Once the vault has synced, the reading history view on each shows today's total from both.

- [ ] `once` On the Mac, set **Idle cut-off** to **45 seconds**. On Android, it still reads **2 minutes (default)**. On Android, set **Minutes a day** to **20 minutes**. On the Mac, it reads the same once synced.

- [ ] `once` On the Mac, read the first half of **MENDING THE NETS**, 20 seconds a page, and close the book. Once the vault has synced, open the book on Android and read the rest of the chapter. The reading data on Android shows **Chapters read** one higher.

- [ ] `once` On Android, with the reading history view open, turn off **Use this vault on more than one device**. Within a second, the view shows only Android's reading. Turn it back on. The Mac's reading is back.

---
## Clean up

- [ ] `once` Close the book on every device. Set **Minutes a day** to **No goal** and **Idle cut-off** to **2 minutes (default)** on each device. Delete the copy of the **Library** dashboard. Turn off **Enable reading history**. Delete every file in `fixtures/!orbis-data` whose name starts with `annotation-workhorse.epub.history.`, and every `orbis-history.*.json` in `!orbis-data/sync`. Remove `historyRemoved` from the book's `.orbis` file.

---
## Done

Note each failure with the step, the device and what happened instead. Change a step here when the behavior it describes changes on purpose.
