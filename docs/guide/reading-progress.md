# Reading Progress

← [User Guide](README.md)

---

## Overview

Orbis Reader saves your reading location in each book and shows your progress in the toolbar.

The Stats tab shows your reading speed, the time remaining and word counts for the open book.

---

## Progress modes

The progress indicator shows one of these modes. When you select it, it moves to the next enabled mode, in this order. 📖 is the book and 📑 is the current chapter.

| Mode | What it shows |
|---|---|
| **📖 Book % complete** | The percentage of the book that you have read |
| **📑 Chapter % complete** | The percentage of the current chapter that you have read |
| **📖 Book position** | The page number and the highest page number in the book, such as `p. 12 of 340`. In a book without page numbers, the location and the total locations, such as `loc. 3 of 99`. See [Page numbers](#page-numbers) |
| **📑 Chapter position** | The page number in the current chapter and the chapter's pages, or the location in the chapter and the chapter's locations |
| **📖 Book time remaining** | The estimated time to finish the book |
| **📑 Chapter time remaining** | The estimated time to finish the current chapter |
| **⏱ Today** | Your minutes today, such as `⏱ 12 min today`, or against your goal, such as `⏱ 12 of 30 min today` or `⏱ 1 h 40 of 3 h this week`. In the cycle while Reading streaks and goals is on. See [Today in the progress indicator](reading-streaks-and-goals.md#today-in-the-progress-indicator) |
| Blank stop | Nothing. The progress indicator is hidden until you select it again |

Until Orbis Reader has your reading speed for the book, a time-remaining mode shows an em dash (—). See [Reading speed](#reading-speed-wpm).

When **Page numbers or locations** is set to **Both**, the cycle shows locations in the two position modes, then the book's page number and the chapter's page number. See [Page numbers](#page-numbers).

---

## Show a different progress mode

Select the progress indicator on the toolbar or in Focus mode. It shows the next enabled mode. You can also run **Cycle reading progress display** from the command palette.

The mode that you select applies to every book that you open on this device. It is not stored for each book. See [Sync and Devices](sync-and-devices.md#settings-shared-between-devices).

---

## Choose the modes in the cycle

1. Go to **Settings → Orbis Reader → Reading behavior → Reading progress indicator**.
2. Enable the modes that you want in the cycle, and disable the others.

At least one mode must stay enabled. When only one mode is enabled, you cannot disable it, and its row shows **The indicator needs at least one mode.**

For the modes and their order in the cycle, see [Progress modes](#progress-modes).

---

## Hide the progress indicator for a short time

Select the progress indicator until it shows nothing. This is the blank stop. To show the progress indicator again, select the empty space where it was. In Focus mode, you can select anywhere along the bottom of the screen, below the text.

The blank stop is always in the cycle. You cannot disable it.

---

## Move or hide the progress indicator

1. Go to **Settings → Orbis Reader → Reading behavior → Reading progress indicator**.
2. For **On the toolbar**, choose **Left**, **Center**, **Right** or **Off**.
3. For **In Focus mode**, choose where the progress indicator is at the bottom of the page.

With **Left** or **Right** on the toolbar, all the buttons are together at the other edge. Both places show the same progress mode. When both are **Off**, the mode switches are hidden.

You can also run a command from the command palette. Each one turns a progress indicator off, or on again in the same place:

- **Toggle toolbar progress indicator**
- **Toggle focus mode progress indicator**

---

## Locations

A location is a position number that Orbis Reader calculates for a book. Locations do not match printed page numbers. For a book that has page numbers, see [Page numbers](#page-numbers).

Orbis Reader makes the location index in the background the first time you open a book. It saves the index for the next time you open the book.

To go to a location number or a percentage, use the Go to bar. See [Reading a Book](reading-a-book.md).

---

## Page numbers

Some EPUB books have the page numbers of a printed edition. In such a book, Orbis Reader shows page numbers in the progress indicator, on the Stats tab, in the contents and in the Go to bar. A book without page numbers shows locations.

The progress indicator shows `p.` before a page number and `loc.` before a location, such as `p. 12 of 340` or `loc. 3 of 99`:

- The total is the highest page number in the book, so an index numbered after the text counts.
- A page is shown as the book numbers it. Pages before page 1 are often numbered in roman numerals, such as `p. xii of 340`.
- The page is the one at the top of the screen. After you go to a page with the Go to bar, the progress indicator can show the page before it. See [Troubleshooting](troubleshooting.md#the-progress-indicator-shows-an-earlier-page-after-go-to).
- A chapter's pages count from 1, on the chapter's first page. When a chapter begins partway down a page, that page counts in both chapters.

In the Navigator, the Contents tab shows the page number where each chapter begins.

Only EPUB books have page numbers. MOBI, AZW3, FB2 and comic books show locations.

### Select page numbers or locations

1. Go to **Settings → Orbis Reader → Reading behavior → Page numbers**.
2. In **Page numbers or locations**, select one:
   - **Page numbers**: the position modes show page numbers. This is the default.
   - **Locations**: the position modes show locations, and the Contents tab shows no page numbers.
   - **Both**: the position modes show locations, and the cycle adds the book's page number and the chapter's page number after them.

With **Both**, where there is no page number, such as on a cover before the first page, the cycle skips the page numbers.

The Stats tab shows page numbers whatever you select.

### Show page breaks in the text

Orbis Reader can show a small, muted page number, such as `| p. 13 ›`, in the text where each page of the printed edition begins. It is off by default.

1. Go to **Settings → Orbis Reader → Reading behavior → Page numbers**.
2. Enable **Show page breaks in the text**.

The page number shows in the line, at the place where the page begins, often partway through a paragraph. It is not part of the book's text. Search, listening, passage selections and notes do not include it.

**Show page breaks in the text** shows when **Page numbers or locations** is set to **Page numbers** or **Both**. With **Locations**, no page breaks show. A book that already shows its page numbers in the text keeps its own, and Orbis Reader does not add a second one.

---

## Reading speed (WPM)

Orbis Reader measures your reading speed in words per minute (WPM). It uses your reading speed to estimate the time remaining, in the progress indicator and on the Stats tab.

Each page that you turn can give one sample: the words on the page and the time that you spent on it. Orbis Reader uses your last 15 samples.

Orbis Reader needs 8 samples before it shows a reading speed or a time remaining.

---

## The Stats tab

The **Stats** tab in the Navigator shows statistics for the open book. The statistics update as you read. To open the tab, run **Open Stats tab** from the command palette.

| Section | What it shows |
|---|---|
| **Reading speed** | Shows **Estimated reading speed** in words per minute, and the number of samples. Before there are 8 samples, it shows **Gathering data…** and a count, such as `(3 / 8 samples)` |
| **Time remaining** | Shows the estimated time to finish **This book** and **This chapter**. The `~` means that the time is approximate. Shows — until your reading speed is known |
| **Progress** | Shows the percentage for the **Book** and the **Chapter**, and the **Location** and **Chapter location**. The location rows show after the location index is made. In a book with page numbers, it also shows **Page** and **Chapter page** |
| **Word counts** | Shows the approximate **Book total**, **Book remaining** and **This chapter**. Shows after the location index is made |

---

## See where you are on your other devices

1. In the **More options** menu, select **Show reading data**.
2. In **Reading activity**, find the device.
3. Optional: To open the book at that device's location, select the location in **Last location**.

You can also run **Show reading data for this book** from the command palette.

For how devices share reading locations, see [Reading on more than one device](#reading-on-more-than-one-device).

---

## The book's reading data

The book's reading data is the page that the book's `.orbis` file shows. It shows the same progress figures as the reader.

To open it, select **Show reading data** in the **More options** menu. You can also select the `.orbis` file in the `!orbis-data` folder.

These parts of the page show your progress:

- **Average reading speed**, beside the **Last read** date.
- **Reading activity**: a row for each device that opened the book, with its **Device**, **Last opened** and **Last location**. Each location is a link that opens the book at that location.

**Reading activity** is available even when the **Device locations** dialog does not open.

The other parts of the page are described in [The .orbis File](orbis-file.md).

---

## How your reading location is saved

Orbis Reader saves your reading location each time you move in the book. When you open the book again, it opens at that location.

Each device has its own reading-location file for each book. This file is a JSON file in the `!orbis-data` folder, in the same folder as the book.

---

## Reading on more than one device

Each device saves its own reading location for a book. Devices do not change each other's reading location.

Your reading speed is stored in the book's `.orbis` file. All your devices share one reading speed for each book.

When you open a book, the **Device locations** dialog can show another device's reading location. See [Sync and Devices](sync-and-devices.md).

---

## Reading status

To mark a book as read, or to put it aside, set its reading status. See [Set the reading status or rating of the book you are reading](library-dashboards.md#set-the-reading-status-or-rating-of-the-book-you-are-reading) in Library Dashboards.

---

## Options and settings

These settings are in **Settings → Orbis Reader → Reading behavior**, under **Page numbers** and **Reading progress indicator**. They apply only to the device where you set them. See [Sync and Devices](sync-and-devices.md#settings-shared-between-devices).

| Setting | What it does |
|---|---|
| **Page numbers or locations** | Under **Page numbers**. What the position modes and the contents show for a book with page numbers: **Page numbers** (the default), **Locations** or **Both**. See [Page numbers](#page-numbers) |
| **Show page breaks in the text** | Under **Page numbers**. Shows a small, muted page number where each page of the printed edition begins. Off by default. See [Show page breaks in the text](#show-page-breaks-in-the-text) |
| **On the toolbar** | Where the progress indicator is on the toolbar: **Left**, **Center** (the default) or **Right**. **Off** hides it |
| **In Focus mode** | Where the progress indicator is at the bottom of the page in Focus mode: **Left**, **Center** (the default) or **Right**. **Off** hides it |
| **📖 Book % complete**, **📑 Chapter % complete**, **📖 Book position**, **📑 Chapter position**, **📖 Book time remaining**, **📑 Chapter time remaining** | Adds each mode to the cycle when it is enabled. All six are enabled by default. At least one must stay enabled |
| **⏱ Today** | Adds the mode to the cycle. Enabled by default. Shown only while Reading streaks and goals is turned on. See [Reading Streaks and Goals](reading-streaks-and-goals.md) |

---

## See also

- [Reading a Book](reading-a-book.md): describes the toolbar, the Navigator and the Go to bar
- [Sync and Devices](sync-and-devices.md): describes how devices share reading locations
- [The .orbis File](orbis-file.md): describes the `.orbis` file and the rest of the reading data
- [Library Dashboards](library-dashboards.md): describes reading status and rating
- [Settings Reference](settings-reference.md): lists every setting
