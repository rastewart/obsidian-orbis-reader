# Test plan — Reading streaks and goals

← [Design Docs](../README.md)

Reading streaks and goals. It covers the switch and its settings page, what counts as reading, the streaks with their rest days, the reading goals with the **Today** mode and their notices, the reading history view with its bests and year in review, the daily note, a finish-by date, finished books, reading lists, the reading data's **Finish by** and **Finished** rows and its **Reading sessions** section with session removal, the Library's **Reading history** widget, turning it off and two devices. What a user sees is in the guide, [Reading Streaks and Goals](../../guide/reading-streaks-and-goals.md), and the design is [Reading streaks and goals](../reading-streaks-and-goals.md).

**Not here.** The progress indicator's other modes are on [Reading a book](reading-a-book.md). Listening itself is on [Listening](listening.md), dashboards and widgets in general are on [Library dashboards](library-dashboards.md), and how a book's files reach another device is on [Sync](sync.md). Each belongs to its own page.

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

- [ ] `once` Close every book. Delete every file in `fixtures/!orbis-data` whose name starts with `annotation-workhorse.epub.history.`, and every `orbis-history.*.json` in `!orbis-data/sync`. Open `fixtures/!orbis-data/annotation-workhorse.epub.orbis` as text and check that it has no `finishBy`, `finishAt`, `finishReached`, `finishSet`, `finished` or `historyRemoved`.

- [ ] `once` In **Settings → Orbis Reader → Reading streaks and goals**, only **Enable reading streaks and goals** shows, off. **Reading behavior → Reading progress indicator** has no **⏱ Today** row.

- [ ] `desktop` Open `annotation-workhorse.epub`. Select the progress indicator until it is blank, then once more. No mode starts with ⏱. The command palette offers neither **Open reading history** nor **Set a finish-by date for this book**. The ribbon has no **Open reading history** icon, and the book's **More options** menu has no **Set a finish-by date…**. Close the book.

- [ ] `once` Open **Setup**. **Reading streaks and goals** shows **Enable**. Select it. It reads **Ready**, and the count goes up by one. The ribbon now has **Open reading history**, a calendar with a clock.

- [ ] `once` The **Reading streaks and goals** page now shows **Streaks**, **Reading goals** and **Tracking options**, in that order. **Streaks** and **Reading goals** each open with a sentence that says what they're for.

- [ ] `once` **Streaks** has **Daily streak rest days** reading **No rest days**, **Weekly streak minimum active days** on **5 days a week** and **Mark rest days**.

- [ ] `once` **Reading goals** has **Daily**, **Weekly**, **Monthly**, **Finished chapters** and **Finished books**, each on **No goal**. **Minimum chapter length** is between the last two, on **100 words**. **Notices for goals and milestones** is on.

- [ ] `once` **Tracking options** has **Count listening time** off and **First day of the week** on **Language default**, with a day after it. **Add reading time to the daily note** is off. **Pause when idle** reads **2 minutes (default)**.

- [ ] `once` In **Settings → Orbis Reader → Devices**, **Use this vault on more than one device** is on, on every device.

- [ ] `once` Set **Daily** to **30 minutes**. Run **Open reading history**. The view says nothing is counted yet. Below that, **Reading goals** shows **Daily reading goal** with **0 min of 30 min**. Close the view and set **Daily** to **No goal**.

---
## Counting

- [ ] `each` Open `annotation-workhorse.epub`. Read the page on screen for 30 seconds, then turn the page. Read that page for 30 seconds and close the book. `fixtures/!orbis-data` has `annotation-workhorse.epub.history.` followed by this device's ID and `.json`. It has one session today, with `readSec` of 50 or more and two or more locations in `locs`.

- [ ] `each` `!orbis-data/sync` has `orbis-history.` followed by this device's ID and `.json`. Its `books` has `fixtures/annotation-workhorse.epub`, with the same `readSec` as the history file.

- [ ] `once` Open the book. Go to the start of **THE FIRST LANTERN** from the Navigator. Note the location in the progress indicator. Read for 30 seconds. Open **Go to**, go to location 80 and read for 30 seconds. Select the floating back button (←). Close the book. The history file's newest session lists the locations read near both places, and none between them.

- [ ] `desktop` Open the book and run **Open reading history**. Note **Reading** under **Today**. Select the book's tab, then switch to another app for 3 minutes. Come back and look at the view. **Reading** has gone up by less than a minute.

- [ ] `mobile` Open the book and read one page. Put the device down, screen on, for 5 minutes. Then run **Open reading history**. **Reading** under **Today** has gone up by about 2 minutes, the **Pause when idle** time, and no more.

- [ ] `mobile` Open the book and start listening from the **Listen** button. Open the full-screen audio player and lock its controls for 3 minutes. Unlock them and stop listening. In the reading history view, **Today** shows **Listening** of 2 minutes or more. *doesn't count toward reading time goals* follows it, since **Count listening time** is off, and there is no **Total time** under **Today**.

- [ ] `mobile` Turn on **Count listening time**. In the reading history view, **Today** shows **Total time**, the reading and the listening together, and no note. Turn it off. The note is back and **Total time** is gone.

---
## Today without a goal

- [ ] `each` Open the book. Select the progress indicator until it starts with ⏱. It reads `⏱ N min today`, with N today's minutes on every device. With a screen reader, it is read as *N minutes read today*.

---
## Streaks and rest days

- [ ] `once` Run **Open reading history**. **Streaks** shows **Daily streak** of at least **1 day**, with nothing after it. **Weekly streak** shows *of 5 days this week*, with the days read so far. On a phone, there is a clear gap between each name and its value. Below them is **Mark rest days**, clear of the line above it.

- [ ] `once` Note the days in **Weekly streak**'s *of 5 days this week*. Mark a day this week that you did not read as a rest day. The number does not change. Unmark the day.

- [ ] `once` Set **Weekly streak minimum active days** to **1 day a week**. **Weekly streak** shows **1 week**. Set it to **No weekly streak**. The view has no **Weekly streak**. Set it back to **5 days a week**.

- [ ] `once` Select **Choose** on **Daily streak rest days**. The dialog lists the days from the week's first day. Check **Saturday** and **Sunday** and select **Save**. The row reads **Saturday and Sunday**.

- [ ] `once` Set **First day of the week** to **Monday**. Select **Choose** on **Daily streak rest days**. The list starts at **Monday**. Select **Cancel**. Set **First day of the week** back to **Language default**.

- [ ] `once` Select **Choose** on **Daily streak rest days**, uncheck both days and select **Save**. The row reads **No rest days**.

- [ ] `once` Run **Toggle today as a rest day**. The Notice **Today marked as a rest day.** shows. Run it again. The Notice **Today is no longer marked as a rest day.** shows. Run it once more, so that today is marked.

- [ ] `once` In the reading history view, hover over today's bar in **Last 30 days**. The tooltip ends with *rest day*. The bar stands on a faint column, which is hidden while today's bar is the full height of the chart. With a screen reader on, the chart's name ends with the number of rest days in the 30 days, such as *1 rest day.* or *3 rest days.* A Saturday or Sunday from when it was a daily streak rest day counts too.

- [ ] `once` Run **Mark rest days**. The dialog lists today under **Marked rest days**. Set **First day** to 2 days from today and **Last day** to 4 days from today. Select **Mark**. The Notice **3 days marked as rest days.** shows, and the list has 4 days. The dialog stays open.

- [ ] `once` Select **Unmark** beside today. The Notice **1 rest day unmarked.** shows, and the list has 3 days. Set **First day** to more than a year ago. **Mark** and **Unmark** can't be selected, and a line says why. Select **Done**.

- [ ] `once` In the reading history view, the year calendar has a square mark on each of the 3 days marked. Select their month. Each has a square under its number. For days in next year, select **Dec**, then **›**. Select **Mark rest days** under **Streaks**. The dialog opens with the 3 days listed. Select **Done**.

- [ ] `each` In the year calendar, select this month's row, then select a day with no mark. It has an outline, its date shows below the days and **Rest day** is off. Turn on **Rest day**. A square shows under the number. Turn it off. The square goes. Select **×**. The year calendar shows no mark on that day.

- [ ] `once` In Settings, under **Daily streak rest days**, choose today's day of the week. Open this month. Today has a circle, and so does that day in each week after it. Earlier weeks don't change. Select today. **Rest day** is on and can't be changed, and a line says where to change it. The year calendar has the same circles, today and in later weeks. Remove the day of the week in Settings. Today's circle and the ones after it go.

---
## The daily goal and Today

- [ ] `once` In **Settings → Orbis Reader → Reading streaks and goals**, set **Daily** to a goal a few minutes above today's total in the reading history view, such as **10 minutes** or **15 minutes**.

- [ ] `each` Open the book. Select the progress indicator until it starts with ⏱. It reads `⏱ N of G min today`, with N today's minutes on every device and G the goal. With a screen reader, it is read as *N of G minutes read today*.

- [ ] `once` The Stats tab shows **Estimated reading speed**, not **Gathering data…**. With the goal 15 minutes or less away, the indicator reads `⏱ N of G min · 📑 ~Xm`, with the time to the end of the chapter. If the chapter end is an hour or more away, it reads as before.

- [ ] `each` Read until the goal is met, and watch the top right of the window. The Notice **Daily reading goal met.** shows within 15 seconds of the goal, with the minutes today, and stays for 10 seconds. The indicator reads `⏱ N of G min today ✓`. Read 2 more minutes. No second Notice shows. It shows once a day on each device, so removing a session or changing the goal does not bring it back. To see it again the same day, run `app.saveLocalStorage('orbis-history-noticed-day', null)` in the developer console and keep reading.

- [ ] `once` On a second device with the book open, the indicator shows ✓ once the vault has synced. No Notice shows on that device.

- [ ] `once` In **Reading behavior → Reading progress indicator**, **⏱ Today** follows the six modes, checked. There is no **🏁 Finish by** row. Uncheck **⏱ Today**. In the book, no mode starts with ⏱. Check it again.

---
## Weekly and monthly goals

- [ ] `once` In **Settings → Orbis Reader → Reading streaks and goals**, **Weekly** offers **30 minutes** to **14 hours**, with **1 h 30 min** among them. **Monthly** offers **2 hours** to **50 hours**.

- [ ] `once` Set **Daily** to **No goal** and **Weekly** to a goal a little above this week's total. In the book, the ⏱ mode reads `⏱ T of G this week`, with hours as `1 h 40` and minutes as `40 min`. Read until it is met. The Notice **Weekly reading goal met.** shows with the week's time, and the mode ends with ✓.

- [ ] `once` Set **Weekly** to **No goal** and **Monthly** to a goal above this month's total. The ⏱ mode reads `⏱ T of G this month`. Set **Weekly** to a goal again: the mode shows the week.

- [ ] `once` In the reading history view, **Reading goals** lists **Weekly reading goal** with **✓ met**, then a **Weekly reading goal streak** row. No **Weekly reading goal met** row shows until two weeks with the goal have ended.

- [ ] `once` Set **Weekly** to **No goal**.

---
## Chapters read

- [ ] `once` In **Settings → Orbis Reader → Reading streaks and goals**, **Finished chapters** has two lists. With **a day**, the first offers **1 chapter** to **10 chapters**. Select **a week**. It offers up to **30 chapters**. Set it back to **No goal**. Run **Show reading data for this book**. Under **Sessions by day**, note how many chapters today shows, or 0 if it shows none. Set **Finished chapters** to one more than that, and **a day**. In the steps below, N is that goal. A goal already met when you set it shows no Notice that day.

- [ ] `desktop` Open the book. From the Navigator, go to **THE LONG WINTER**. If you read it in the steps above, use a chapter after **SPRING TIDES** instead, here and in the next two steps. Read at your normal pace until you turn past the chapter's last lines. The next chapter may start on the same page. A page counts unless you turn it much faster than anyone reads. That is under about 10 seconds in a narrow window, or 20 seconds in a wide window with two columns. The Notice **Daily chapters goal met.** shows at the top right for 10 seconds, with N read today. It shows when you leave the page with the last lines, and not on a page before.

- [ ] `once` Run **Open reading history**. **Reading goals** lists **Daily chapters goal** with **N of N chapters** and **✓ met**, then **Daily chapters goal streak**. For a goal of 1 it reads **1 of 1 chapter**.

- [ ] `once` Run **Show reading data for this book**. **Chapters read** is below the **Reading activity** table and **Reading sessions** is below it. A line is between them and **Contents**, and all three have the same arrow and type size. At the right of **Chapters read** is a number of a total, one higher than before unless you have read the chapter before. Select it. **THE LONG WINTER** is listed with today's date and no **×**. Select it. The book opens at the start of that chapter. Go back to the reading data. Under **Sessions by day**, today shows N chapters read. Select today. The newest session ends with **Chapter read: THE LONG WINTER**.

- [ ] `once` From the Navigator, go to **SPRING TIDES** and turn back a page, to the end of **THE BELL TOWER**. Read it for 20 seconds and turn the page. **Chapters read** has not changed.

- [ ] `once` Now go to the start of **THE BELL TOWER** from the Navigator and read it, up to its last page. **Chapters read** is one higher before you turn past the end, or as you do, since you reached its end in the step above.

- [ ] `each` Go to a chapter that has not counted this week. Run **Mark chapter as read**. The Notice **Marked as read:** shows with the chapter's name. **Daily chapters goal** is one higher. In the reading data, **Chapters read** lists the chapter with **×**, and today under **Sessions by day** has an entry with the time and **Marked as read**, no length, and the chapter's name on the line below.

- [ ] `each` In the same chapter, run **Mark chapter as read** again. The Notice **No longer marked as read:** shows with the chapter's name. **Daily chapters goal** is back to what it was, and the entry is gone.

- [ ] `once` Go to a chapter that counted by itself today. Run **Mark chapter as read**. The Notice **Already counted as read in the last 7 days:** shows, and **Daily chapters goal** does not change.

- [ ] `mobile` Note **Words read** in the reading data. Open the book at a page not read today, read it for 20 seconds and go to the home screen without turning the page. Close Obsidian from the app switcher. Open it again. **Words read** is higher.

- [ ] `each` Set the display style to **Scrolled mode**. From the Navigator, go to **THE LOST LEDGER**. Read past the start of **A VISIT TO KETTLEBY** at your usual pace, scrolling a few lines at a time. **Chapters read** in the reading data is one higher. In the reading history view, **Daily chapters goal** is past the goal, so it reads as the total alone with the goal after it, such as **3 chapters ✓ goal of 2 met**.

- [ ] `each` Still in **Scrolled mode**, go to **THE HARBOR WALL**. Scroll through it without stopping, in less than 10 seconds. **Chapters read** has not changed. Set the display style back to **Paged mode**.

- [ ] `each` Go to the start of a chapter that has not counted this week. Start listening, open the full-screen audio player and listen to the whole chapter. A listening speed of 2× or more makes it shorter. **Daily chapters goal** is one higher once the next chapter starts. Pages do not need to turn.

- [ ] `desktop` Go to the start of another chapter that has not counted this week and start listening. Select another tab until the chapter ends. **Daily chapters goal** is one higher.

- [ ] `once` Go to the start of a third such chapter and start listening. Open the full-screen audio player. Skip forward every few seconds until the next chapter starts. **Daily chapters goal** does not change.

- [ ] `each` Close the book. In its reading data, select **Mark as finished**. The dialog has **Date**, set to today, with **Whole book** selected. Select **Chapters**. A list of the chapters shows, and **Save** is off. Enter a date a month ago and select two chapters. Select **Save**. The Notice **2 chapters marked as read.** shows. **Chapters read** goes up by two and lists both with that date and **×**. **Daily chapters goal** does not change.

- [ ] `once` Select **Mark as finished** and **Chapters** again. Enter a date 3 days after that one. The two chapters are dimmed, show **Marked as read** with their date and year and can't be selected. Enter a date 10 days after it. They can be selected. Enter tomorrow's date. **Save** is off. Select **Cancel**.

- [ ] `once` Under **Chapters read**, select **×** beside one of the two. The **Remove this mark?** dialog shows. Select **Remove**. The chapter goes from the section, which stays open, and from **Sessions by day**. Remove the other one the same way.

- [ ] `ipad` Open **Mark as finished**, **Mark rest days** and **Set a finish-by date…** in turn. No calendar shows until you select a date field. Do the same on an iPhone.

- [ ] `android` Open **Mark as finished**, **Mark rest days** and **Set a finish-by date…** in turn. In each date field, the calendar icon is clear of the date.

- [ ] `mobile` On a phone, the **Mark as finished** dialog fits the screen, the list of chapters scrolls and the date field opens the system's date picker. **Chapters read** shows each name with its date.

- [ ] `once` Open `parts-and-chapters.epub`. From the Navigator, go to **PREFACE** and read it at your normal pace until you turn past its end. In the book's reading data, **Chapters read** lists **PREFACE**. Note the total. Read the next page, **PART I**, and turn it. **PART I** is not listed.

- [ ] `once` Set **Minimum chapter length** to **500 words**. The total in the reading data is lower, and **PREFACE** is still listed. Set it to **Any length**. The total is higher than at first, and **PART I** is not listed. Go to **PART I**, wait 5 seconds and turn the page. **PART I** is listed.

- [ ] `each` Set **Minimum chapter length** to **250 words**. Once your devices have synced, it reads **250 words** on the others. Set it back to **100 words**.

- [ ] `once` Set **Finished chapters** to **No goal**.

---
## The reading history view

- [ ] `each` Select **Open reading history** on the ribbon. A tab named **Reading history** opens. Close it, and open it again with the command **Open reading history**. **Today** shows **Reading**, once, then **Listening** if you listened today. **Streaks** follows. **Reading goals** shows **Daily reading goal** with **✓ met** after its minutes, then **Daily reading goal streak** of at least **1 day**. *longest* follows only when an earlier streak was longer.

- [ ] `each` **Last 30 days** has a bar for today, with a line at the goal's height, and a tooltip when you hover over the bar or touch it. Below it are **Days read** and **Total time**. **Recently read** lists **Annotation Workhorse** in the link color, with no fill behind the row until you hover over it, and its time and today's date. Select it. The book opens in a new tab, and the view stays open.

- [ ] `desktop` Drag the **Reading history** tab into the right sidebar. Read for a minute in the book. The view's minutes go up without being opened again. Press Tab to move to the book in **Recently read**. Its focus ring shows.

- [ ] `once` Set **Daily** to **No goal**. **Reading goals** goes from the view, and **Streaks** stays. In the book, the ⏱ mode reads `⏱ N min today`. Set the goal back as it was.

---
## Bests and the year

- [ ] `each` In the reading history view, **Personal bests** shows **Longest daily streak** and **Best day**, with today's date if today is your best. **Best week** says *week of* and a date.

- [ ] `each` **Year in review** shows a year list with this year first. Below it, the calendar has a row for each month. Today's square is shaded, and the days after today are outlines. Below it, a key shows **Daily streak rest day** with a circle, **Marked rest day** with a square and the shades from **0 min** to **1 hour+**. Hover over today's square on a desktop. Its tooltip shows today's date and time.

- [ ] `each` Select the row for this month. **Reading calendar** opens with the month's name between **‹** and **›**, and its time and days read on the line below. Today is selected, with its time and **Rest day** below the days. The key is at the bottom, with shades from **0 min** to **1 hour+**. Select **‹** and **›**. The month changes, and the buttons stay in the same place. Select **×**. The page is where you left it.

- [ ] `phone` Open a month and tap several days. Each tap selects the day you meant. The numbers are easy to read on every shade.

- [ ] `desktop` Press Tab to move to a month's name and press Enter. The dialog opens with the focus ring around the selected day, whose outline still shows. Press Tab. The focus ring moves to the next day, and the selected day stays the same. Press Enter to select it. Press Enter again. **Rest day** turns on, and the day has a square. Press Space. Both go. Click the day. Nothing changes. Press each arrow key. The selection moves by a day or a week, and goes into the next month after the last day. Press Escape. The focus ring is back on the month's name.

- [ ] `each` Below the key, **Total time**, **Days read**, **Longest daily streak**, **Books finished**, **Chapters read** and **Words read** show. **Most-read book** shows **Annotation Workhorse** in the link color, with its time. Select it. The book opens in a new tab.

- [ ] `once` If the year list has an earlier year, select it. The calendar has no outlined squares and shows that year's days. Press Tab to move to the year list. Its focus ring shows, and the arrow keys choose a year.

- [ ] `desktop` Open the view in the right sidebar. The calendar fits, with up to 31 squares a row.

- [ ] `once` With a screen reader on, move to the calendar. Each month's name reads with its year and time. The calendar's own name is *Minutes read each day of* the year, then the days read and the total time, such as *12 days read, 3 h 20 min total.*

- [ ] `once` Milestones can't be reached on demand. When one shows, such as **You’ve read for 10 hours.**, check it shows on one device only.

---
## The daily note

- [ ] `once` If today's daily note exists, rename it, such as to `Today old`. In **Settings → Orbis Reader → Reading streaks and goals**, turn on **Add reading time to the daily note**. Open the book, read for a minute and close it. No daily note is created.

- [ ] `once` Run **Open today's daily note**. Open the book, read for a minute and close it. Today's daily note has `## Reading` at the end, with `- Read N min in` and a link to the book. Select the link. The book opens.

- [ ] `once` Read for another minute and close the book. The same line shows the new time. There is still one line for the book.

- [ ] `once` In the note, change the line to `- Finished part one of` and the link. Read and close the book again. Your line stays as you wrote it.

- [ ] `once` Turn off the **Daily notes** core plugin. Read and close the book. The note doesn't change. Turn the core plugin back on.

- [ ] `once` Turn off **Add reading time to the daily note**. Delete the daily note that this test created. If you renamed your own, give it back its name.

---
## A finish-by date

- [ ] `once` Open the book. In its **More options** menu, **Set a finish-by date…** and **Mark as finished** follow **Show reading data**, in a group of their own, each with a calendar icon on mobile. Select **Set a finish-by date…**. A dialog titled **Finish by** opens, with **Date** and **End point**. **End point** reads **End of the book** and lists the contents. **Save** is disabled until a date is chosen.

- [ ] `once` Choose a date 10 days from today. Under **End point**, select **THE NIGHT FERRY**. Select **Save**. Select the progress indicator through its cycle. No mode starts with 🏁.

- [ ] `once` Run **Show reading data for this book**. At the top, below the reading speed, **Finish by** shows the date and **Gathering data…** or the minutes a day, with **Change**. Under them, **To THE NIGHT FERRY** and the words left show. With the pace known, **On track** or **Behind** follows the minutes a day, and the average since the date was set shows under them, such as `8 min today`.

- [ ] `once` Run **Open reading history**. **Finish by** follows **Reading goals** and lists **Annotation Workhorse** with the same minutes a day as the reading data, such as `18 min a day to <date>`, or **Gathering data…**. With the pace known, **On track** or **Behind** follows. With the minutes a day read today, it is **On track**. Select the book. It opens.

- [ ] `once` In the reading history view, hover over **Change** beside the book. The tooltip names the book. Select **Change**. The finish-by dialog opens with the book's date and **THE NIGHT FERRY**. Choose a date one day later and select **Save**. The book's line shows the new date.

- [ ] `once` In the book, go to the last page of **THE NIGHT FERRY** from the Navigator, read it for 30 seconds and turn the page. The Notice **Finish-by goal reached.** shows with **Mark as finished**. Don't select it. The reading data shows **Reached on** with today's date and no **Words left**. In the reading history view, the book reads `Finish by <date> ✓`.

- [ ] `once` Run **Set a finish-by date for this book** again. The dialog shows the date and **THE NIGHT FERRY**, with **Clear**. Choose a date one day later and select **Save**. The ✓ is gone. The goal starts again.

- [ ] `once` On a second device, once the vault has synced, the reading data shows the new date. The reading history view's **Finish by** section shows the new date.

- [ ] `once` Run **Set a finish-by date for this book**. Choose yesterday's date and select **Save**. The reading data's **Finish by** says **The date has passed**. In the reading history view, the book reads `Finish by <date> · The date has passed` and stays listed.

- [ ] `once` In the reading data, select **Change** on **Finish by**, then **Clear** in the dialog. The row shows **Not set** and **Set a date**. The reading history view has no **Finish by** section.

---
## Finished books

- [ ] `once` In **Settings → Orbis Reader → Reading streaks and goals**, set **Finished books** to **1 book** and **a week**. Its period list offers **a week**, **a month** and **a year**.

- [ ] `desktop` Close the book and open it again. Go to the last page from the Navigator, read it for 30 seconds and turn back a page. The Notice **You reached the end.** shows with **Mark as finished**. Select it. The Notices **Marked as finished today.** and **Weekly books goal met.** show.

- [ ] `desktop` Run **Mark this book finished**. The Notice **This book is marked as finished today already.** shows. Go to the last page again, read it and turn back a page. No offer shows.

- [ ] `once` Run **Open reading history**. **Reading goals** lists **Weekly books goal** with **1 of 1 book** and **✓ met**. **Finished this year** lists **Annotation Workhorse** with today's date. Select it. The book opens.

- [ ] `once` Run **Show reading data for this book**. At the top, below the reading speed, **Finished** lists today's date with **×**, and **Mark as finished**. The book's `.orbis` file has `finished` with today's date.

- [ ] `once` Select **×** beside the date. The **Remove this date?** dialog shows. Select **Remove**. **Finished** reads **Not yet** with **Mark as finished**. The reading history view no longer lists the book under **Finished this year**.

- [ ] `once` Turn on the Library. In **Annotation Workhorse**'s title note, set `reading_status` to `reading` in its properties. The book's finished dates don't change. The book's **More options** menu has **Set reading status…** and no **Mark as finished**. In the book, run **Mark this book finished**. The note's `reading_status` reads `read`, and its `date_read` is today.

- [ ] `once` In the reading data, remove today's date again. In the Library, set **Annotation Workhorse**'s status to `reading`, then to `read`. The reading data lists today's date under **Finished** again. The note's `date_read` is unchanged, since it keeps the first finish.

- [ ] `once` Set the note's `reading_status` to `reading` and empty its `date_read`. In the reading data, select **Mark as finished**, enter a date three months ago and select **Save**. **Finished** has that date, and the note has not changed. Set `reading_status` to `interested`. Select **Mark as finished** again, enter a date two months ago and select **Save**. The Notice **Marked as finished on** shows with the date. **Finished** has one new date, that one. The note's `reading_status` reads `read`, and its `date_read` is that date. Remove both dates with **×**, and put `date_read` back to today.

- [ ] `once` With a book you finished in the last few days and haven't opened since, set its note's `reading_status` to `reading` and empty its `date_read`. Select **Mark as finished**, enter the day you finished it and select **Save**. The note's `reading_status` reads `read`, and its `date_read` is that date.

- [ ] `phone` Scroll a book's reading data to the end, then the reading history view and the Library. The last line of each stops above Obsidian's navigation bar.

- [ ] `mobile` On a phone, the reading history view lists the book under **Finished this year** once the vault has synced. Open the book there, go to the last page, read it and turn back a page. No offer shows, since it was marked today.

- [ ] `once` Set **Finished books** to **No goal**. Remove today's date from **Finished**. Turn the Library back off and put the note's `reading_status` back to `read`.

---
## Reading lists

- [ ] `once` Turn on the Library. Open the title notes of **Annotation Workhorse** and **First Open**. A title note has no `tags` property until you add one. In each, select **Add property**, name it `tags` and enter `e2e-list` as its value. Set **Annotation Workhorse**'s `reading_status` to `reading`. Set **First Open**'s to `read`, with `date_read` today.

- [ ] `once` In **Settings → Orbis Reader → Library dashboards → Dashboards and collections**, add a title note collection named **Test list**. Add a condition with **Tag**, **is** and `e2e-list`. The dialog has a third tab, **Reading goal**. Select it.

- [ ] `once` Enter a **Finish by** date before today and select **Save**. The Notice **Enter a finish-by date on or after the first day.** shows and the dialog stays open. Enter a date a month from now and select **Save**.

- [ ] `once` Run **Open reading history**. **Reading lists** lists **Test list** with **1 of 2 read · 1 left by** and the date.

- [ ] `once` Add a widget showing **Test list**'s titles to a dashboard and open the library. Under the widget's heading, **1 of 2 read · 1 left by** and the date show.

- [ ] `desktop` Open **Annotation Workhorse**, run **Set reading status** and select **Read**. The Notice **Reading list goal met. Test list: 2 books read.** shows. The view reads **2 of 2 read** with **✓ met**, and so does the widget.

- [ ] `once` Set **Annotation Workhorse**'s status to `reading` and back to `read` from the Library. No second notice shows.

- [ ] `mobile` On a phone, the collection dialog's **Reading goal** tab fits the screen, and the date fields open the system's date picker.

- [ ] `once` Edit **Test list**, select **Clear** on **Reading goal**, then **Save**. **Reading lists** goes from the view and the line from the widget. Delete the widget and **Test list**. Take `e2e-list` off both notes, put their `reading_status` back and remove today's finished date from **Annotation Workhorse**'s reading data.

---
## Removing a session

- [ ] `once` In the reading data's **Reading sessions**, note **Reading** under **This book**. The section ends with **Open reading history**, below **Sessions by day**. Select it. The reading history view opens. Go back to the reading data. **Reading sessions** shows the number of sessions beside its name. Under **Sessions by day**, each day shows its date and total, newest first. Select today. Each session shows its time and its length on the first line, then the names of the chapters it finished, then its listening and its locations if it has any. The device is last and shows only if more than one device has read the book. A session shorter than a minute shows **under 1 min**, not **0 min**. Select **×** beside the newest. The **Remove this session?** dialog says *Its time comes out of the totals on every device.* Select **Remove**.

- [ ] `once` **Reading sessions** and today stay open, and the focus is on the next session's **×**. **This book** and today's total show less time, by the session's length, the session is gone from the list and the count is one lower. In the reading history view, **Today** has gone down by the same amount. The book's `.orbis` file has a `historyRemoved` list with one entry. The history file still has the session.

- [ ] `once` On a second device, the reading history view's totals go down by the same amount once the vault has synced.

- [ ] `mobile` On a device that listened under **Counting**, the reading data marks that session *Listening, no input for* and a time, if it played 30 minutes or more past the last touch. Its day shows the same mark while closed.

---
## The Library widget

- [ ] `once` In **Settings → Orbis Reader → Library dashboards**, enable the library if it is off. Select **Make a copy** next to **Library**, then **Show widgets** next to the copy and **Add a widget**.

- [ ] `once` In **Shows**, **Reading history** is the last choice. Select it. The **Collection** row goes, and the heading's placeholder reads **Reading history**. The **Properties** tab has a switch for each of the ten parts, all on. The **View** tab says *Reading history has no view to choose.* Select **Save**.

- [ ] `each` Open the library and show the copy. A **Reading history** widget shows the same panel as the reading history view. Select **Annotation Workhorse** in it. The book opens.

- [ ] `each` Edit the widget. On its **Properties** tab, turn off every part but **Streaks**. The **Streaks** switch can't be turned off. Turn on **Year in review** and select **Save**. The widget's row reads *Reading history · 2 of 10 parts*. In the library, the widget shows only **Streaks** and **Year in review**. **Open reading history** still shows every part.

- [ ] `once` Edit the widget again and turn on all ten parts. Select **Save**. The widget's row reads *Reading history*, and the widget shows the whole panel.

- [ ] `once` With the library open beside the book, read for a minute. The widget's minutes go up, and the rest of the library does not flash.

---
## Turning it off

- [ ] `once` Turn off **Enable reading streaks and goals**. The **Reading streaks and goals** page shows only the switch. The reading history view closes. The library shows no **Reading history** widget and no empty heading. The reading data has no **Finish by** or **Finished** row and no **Chapters read** or **Reading sessions** section. The ribbon has no **Open reading history** icon.

- [ ] `desktop` In the book, no mode starts with ⏱. The palette offers none of its commands. Read for a minute. The history file does not change.

- [ ] `once` Turn **Enable reading streaks and goals** on again. The widget, the section and the ribbon icon are back. Run **Open reading history**. The history is all there.

---
## On a second device

These steps use two devices with the synced vault open, the Mac and Android, unless a step says otherwise.

- [ ] `once` Read 2 minutes on the Mac and 2 minutes on Android. Once the vault has synced, the reading history view on each shows today's total from both.

- [ ] `once` On the Mac, set **Pause when idle** to **45 seconds**. On Android, it still reads **2 minutes (default)**. On Android, set **Daily** to **20 minutes**. On the Mac, it reads the same once synced.

- [ ] `once` On the Mac, mark tomorrow as a rest day with **Mark rest days**. Once the vault has synced, the dialog on Android lists it. Unmark it on Android. Once synced, the Mac's dialog no longer lists it.

- [ ] `once` On the Mac, read the first half of **MENDING THE NETS**, 20 seconds a page, and close the book. Once the vault has synced, open the book on Android and read the rest of the chapter. The reading data on Android shows **Chapters read** one higher.

- [ ] `once` On Android, with the reading history view open, turn off **Use this vault on more than one device**. Within a second, the view shows only Android's reading. Turn it back on. The Mac's reading is back.

---
## Clean up

- [ ] `once` Close the book on every device. Set **Daily** to **No goal** and **Pause when idle** to **2 minutes (default)** on each device. Delete the copy of the **Library** dashboard. Turn off **Enable reading streaks and goals**. Delete every file in `fixtures/!orbis-data` whose name starts with `annotation-workhorse.epub.history.`, and every `orbis-history.*.json` and `orbis-rest-days.*.json` in `!orbis-data/sync`. Remove `historyRemoved` from the book's `.orbis` file.

---
## Done

Note each failure with the step, the device and what happened instead. Change a step here when the behavior it describes changes on purpose.
