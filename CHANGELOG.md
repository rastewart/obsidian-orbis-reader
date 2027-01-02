# Changelog

All notable changes to Orbis Reader are documented here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/). Orbis Reader uses [Semantic Versioning](https://semver.org/).

<!-- Each release has its own Added, Changed, Fixed and Removed, so a heading may repeat under different releases. -->
<!-- Orbis Reader shows these notes in its What's new dialog. Lines for maintainers and reviewers, not readers, go under Maintenance, which the dialog leaves out. -->
<!-- markdownlint-configure-file { "MD024": { "siblings_only": true } } -->

---

## [Unreleased]

### Added

- **Sleep timer.** Listening can pause by itself after a time or at the end of a chapter. Select the stopwatch at the top right of the full-screen audio player, or run *Set sleep timer…*. Choose 15, 30 or 60 minutes, another time, or a number of chapters. The audio starts if it isn't playing, and the time left shows in the player and over the book. To change the three preset durations, go to **Settings → Listening → Sleep timer durations**.

### Fixed

- **Footnote numbers read aloud.** Footnote numbers are no longer read aloud, and the sentences on each side of one are no longer joined. The number stays on the page. A recording you already have includes the numbers until you make it again.
- **Wrong chapter played after choosing one.** While listening, choosing a chapter in the navigator could play a different chapter, or leave the audio where it was. Going to a percentage, going back and **Previous track** with a recording could do the same. The audio now goes to the chapter you choose and starts at its heading.
- **Audio stopped at the end of a chapter.** With a live voice, if the next chapter was already on screen when the audio reached the end of one, listening stopped. It now continues.
- **Audio played after Pause or closing.** With a recording, if you selected **Pause** or closed the listening bar while another chapter was loading, that chapter played anyway. It no longer does.
- **Interruptions in Pocket mode.** The screen could go back to the book's colors while the controls were locked, such as when a setting arrived from another device. It now stays black. The notice that you reached the end of the book now waits until you unlock the controls.
- **Chapter name missing in the audio player on a phone.** On a small screen, the full-screen audio player cut off the chapter's name or didn't show it. The cover is now smaller when there is less room, and a long name has two lines.
- **Buttons covered in the audio player on a phone.** Obsidian's buttons at the bottom of the screen covered the last row of the full-screen audio player. They are now hidden while the player is open.

---

## [0.1.18] — 2026-12-31

### Added

- **Bookshelf view.** A new view for Library widgets that shows titles as books on a shelf. Select a spine to see the cover, with the title, the author and a button that opens the book. Select the cover to put the book back. To use it, set **View** to **Bookshelf** in the widget's settings. If the collection is grouped, each group starts its own shelf. To see the titles on several shelves, set **Expanded view** to **Bookshelf**, then select **Show all**.

  The idea comes from [Bookcase](https://github.com/bobbleheadjoe/bookcase), an Obsidian plugin by Mike Schmitz, and the view includes code adapted from it. Mike introduces the plugin in the video [I Made a Virtual Bookshelf for Obsidian](https://youtu.be/tDmR73WlX2A). To learn more about Mike's work, visit [Practical PKM](https://practicalpkm.com/).
- **Open books with the auto-scroll bar.** In **Reading behavior**, set **Open with** to **Auto-scroll bar**. The bar opens only in Scrolled mode, and the text doesn't move until you select **Play**.

### Fixed

- **Screen left on after auto-scroll.** Closing a book while auto-scroll was playing could keep the device's screen on until you left Obsidian.
- **Battery use after closing a book.** Closing a book's tab left a small task running until you restarted Obsidian.

---

## [0.1.17] — 2026-12-30

### Added

- **Reading ruler.** In Scrolled mode, a reading ruler can keep a few lines clear and dim the rest of the page. It helps you keep your place as the text moves. To turn it on, select **Reading ruler** in the book's **More options** menu or run *Toggle reading ruler* from the command palette. It works with auto-scroll or without it. To move the ruler up or down the page, drag the handle beside it. In **Reading behavior**, choose from 1 to 9 lines, how much the rest is dimmed, and whether the handle is on the left, on the right or off. To add the **Reading ruler** button to the toolbar, turn it on in **Appearance → Toolbar**.
- **A Scrolled mode button.** To change between Paged mode and Scrolled mode, select **Scrolled mode** in the book's **More options** menu. To add the button to the toolbar, turn it on in **Appearance → Toolbar**.
- **Commands for auto-scroll.** *Play or pause auto-scroll* also opens the auto-scroll bar if it's closed. *Increase auto-scroll speed* and *Decrease auto-scroll speed* change the speed. When you open the command palette, the text now stops until you close it. Before, you had to select **Play** again.

### Fixed

- **Changing the reader theme in Scrolled mode.** The end of the section could be cut off until you went to another section or changed the size of the text or the page.
- **Toggle scrolled mode in books with a fixed layout.** The command changed the mode for your other books. Now it shows a notice and changes nothing.
- **Escape in a dialog.** Closing a dialog, such as What's new, with Escape could also close the auto-scroll bar.

---

## [0.1.16] — 2026-12-29

### Added

- **Auto-scroll.** In Scrolled mode, the text can now move up by itself while you read. To open the auto-scroll bar, select **Auto-scroll** in the book's **More options** menu or run *Toggle auto-scroll* from the command palette. Then select **Play**. Select anywhere on the page to pause, and use **−** and **+** to change the speed. It pauses at the end of a section. Select **Next section** to continue. To add the **Auto-scroll** button to the toolbar, turn it on in **Appearance → Toolbar**.
- **A Next section button in Scrolled mode.** Scrolled mode shows one section of the book at a time. A **Next section** button is now shown after the last line, so you can see where a section ends and go on from there.
- **Order the toolbar's buttons.** In **Appearance → Toolbar**, drag the buttons into the order you want. A preview shows the toolbar on this device and which buttons are in the **More options** menu instead. A button that is on but has no room says **Doesn't fit**. Buttons closest to the **Middle** line move to the **More options** menu first. Each device has its own order. You can also add a **Go to location** button, which opens the Go to bar.
- **Hide a button completely.** A button that you turn off in **Appearance → Toolbar** is still available in the book's **More options** menu. To take it out of the menu too, turn it off again under **In the More options menu**, at the end of the same page.
- **Move the progress indicator.** In **Reading behavior**, choose **Left**, **Center**, **Right** or **Off** for the indicator on the toolbar and for the one in Focus mode. Before, it was either centered or off. The new command *Toggle focus mode progress indicator* turns the one in Focus mode on and off.

### Changed

- **Going back a section in Scrolled mode.** The **‹** arrow now goes to the end of the previous section, as it does in Paged mode. Before, it went to the start of the previous section.
- **The toolbar's buttons share both sides evenly.** If you turned off several buttons on one side, a button can move to the other side of the progress indicator.
- **The command for the progress indicator.** *Toggle reading progress indicator* is now *Toggle toolbar progress indicator* and no longer changes the progress indicator in Focus mode. A hotkey that you set for it still works.

### Fixed

- **Notices that name more than one device or book.** They now say *Laptop and Tablet* instead of *Laptop, Tablet*.
- **Your place in a book.** If you opened a book and closed it again without turning a page, the next time it could open at the start of the chapter or the start of the book. Reloading Obsidian could do the same, most often from the command palette on a phone.
- **Your place in Scrolled mode.** After the on-screen keyboard opened or a sidebar changed the width of the page, the next scroll wasn't saved. The page could then jump back to where you were before.
- **Page keys in Scrolled mode.** Space, Page Up, Page Down and the left and right arrows now slide the text and keep the last two lines in view. Before, the text jumped a whole screen. Holding Space moves it only once. At the start of a section, one press now goes back to the previous section. Before, it could take two.
- **The progress indicator when it is blank.** It is now easier to select to bring it back. On the toolbar, the area to select is wider and as tall as the toolbar. In Focus mode, you can select anywhere along the bottom of the screen. A swipe on the indicator no longer opens Obsidian's side panels or command palette.
- **Swiping in the Navigator.** On a phone or tablet, a swipe down in the Navigator now only scrolls it. Before, it could open Obsidian's command palette. A sideways swipe there no longer opens Obsidian's side panels either.
- **Recording progress in Focus mode on phones.** The button that shows a recording's progress was below the bottom of the screen. It is now above the progress indicator.
- **The debug log on phones.** Obsidian's buttons no longer cover the buttons in the debug log. The debug button and the button that shows a recording's progress now stay above Obsidian's navigation bar.

---

## [0.1.15] — 2026-12-28

### Added

- **Paragraph indent.** Set the indent at the start of each paragraph to none, small, medium or large, or follow the book. The setting is in **Appearance** and under **More** on the display style bar's **Spacing** tab. The command *Cycle paragraph indent* also changes it.
- **Table of contents repair.** In some EPUB books, the links in the table of contents go to the wrong place, or the chapters aren't listed. After you open a book, Orbis Reader now checks for large gaps in the book's table of contents. If it can find the missing chapters in the text, the **Contents** tab shows **Fix table of contents**. If the links are wrong but the button doesn't show, run the command *Fix table of contents…*. Check the list of chapters before you apply the change. The book file doesn't change, and you can restore the original at any time.

### Changed

- **Pages that aren't in the table of contents.** When you add a recording, the tracks for these pages now show **not in contents**.

### Fixed

- **Chapters in more than one file.** In some books, the rest of a chapter was listed as a separate page, often under the book's name. It's now part of its chapter in recordings, exports and search results. Recordings you already have still match their tracks.
- **The full-screen audio player opens in the next book.** If books were set to open in the player and it was showing, another book opened in the same tab showed its page instead.

---

## [0.1.14] — 2026-12-27

### Added

- **A list of your devices.** The **Devices** settings page lists the devices that have written to your vault, with the version of Orbis Reader on each one and the date that it was last active. Select **Mute alerts** beside a device that you no longer use, and Orbis Reader stops asking you to update it.
- **Daily reminders to update.** When your devices have different versions, Orbis Reader now reminds you once a day until they match, instead of once. Turn off the reminders for this device or for your other devices in the **Devices** settings.

### Fixed

- **Your other devices find out about an update sooner.** With some sync tools, they could still see the old version until you restarted Obsidian a second time.
- **Drop caps line up with the text.** In some books, the large first letter of a chapter sat too low and indented a line too many, more so with wide line spacing.
- **Captions stay on the page.** On a narrow screen, the caption of a wide picture could be cut off and run over the next page. On a wide screen, a picture or caption that the book centers could sit at the left.

---

## [0.1.13] — 2026-12-27

### Added

- **Download history.** Book sources lists the books you downloaded, from this version on. Remove a download to free space and keep its marks, notes and place, then download it again later. Search the list, show one source or sort it by title, author, source or download date. Update Orbis Reader on every device before you remove a download.
- **Open a book from the download report.** Select **Open** beside a book that was saved or was already in your vault.
- **Reminders to update every device.** If you use a vault on more than one device, the notice after an update reminds you to update the others. When your devices share their Orbis Reader configuration, a notice also names a device that has another version.

### Changed

- **Book sources open in a tab.** Before, they opened in a dialog, so you lost your place when you closed it. Now you can use other tabs while books download, and your place, your search and the books you selected stay.

### Fixed

- **Searching Project Gutenberg works again.** Every search showed *The source says there is nothing at that address*, because Project Gutenberg removed a file that the search depended on. Orbis now searches Project Gutenberg directly.
- **No specks at the edge of a page.** With **Text margins** at 0 and one column, the ends of the previous page's lines could show at the left edge, more so with **Bold text** on. Pages now keep a few pixels apart.

---

## [0.1.12] — 2026-12-26

### Added

- **Reading streaks and goals.** Track how long you read and listen each day, in every book and on every device. It is off until you enable it in **Setup** or on the new **Reading streaks and goals** settings page. Update Orbis Reader on all your devices, so that an older version does not turn it off again. Reading time counts while the book is in front of you and you have used it in the last 2 minutes by default. Listening with text-to-speech counts as listening, even with no input. A page counts as read only if it was on screen long enough to read, so the pages that a link or **Go to** skips do not count. Your reading history is stored in files beside each book.
  - **Chapters read.** A chapter counts once you read at least 80% of it and reach its end within 30 days, on any device. A jump to a chapter's end does not count the chapter as read. Text that you listen to counts as it is spoken, even with its page off screen. **Minimum chapter length** sets how many words a section needs in order to count as a chapter, 100 words by default. To count a chapter yourself, or to undo that, run **Mark chapter as read** from the command palette.
  - **Finished books.** When you reach the end of a book, a notice offers **Mark as finished**. You can also select it in the book's **More options** menu while the Library is off, or run **Mark this book finished** from the command palette. With the Library on, marking a book finished marks its title note **read**, and marking it **read** in the Library marks it finished.
  - **Count listening time**, off by default, counts listening toward your streaks and reading time goals. Your history shows reading and listening separately either way.
  - **Pause when idle**, set on each device, sets how long reading time keeps counting after your last input, from 30 seconds to 3 minutes.
  - **Streaks.** The daily streak counts the days in a row that you read for at least a minute. The weekly streak counts the weeks in a row that you read on at least 5 days. To change how many days a week you need to read, set **Weekly streak minimum active days** in settings. **Daily streak rest days** keeps the daily streak going on the days of the week when you don't plan to read. **Mark rest days** marks any day as a rest day, in the past or up to a year ahead, and **Toggle today as a rest day** marks or unmarks today.
  - **Reading goals.** Set a goal for reading time per day, per week or per month, for finished chapters per day, per week or per month, or for finished books per week, per month or per year. Each goal has a streak of the periods in a row that you met it. It also has a hit rate, such as *9 of the last 12 weeks*. A notice shows when you meet a goal.
  - **Milestones.** A notice shows once after 10, 50, 100, 250, 500 and 1,000 hours of reading and listening, at 100,000 words read and each million words read, and at 10, 25, 50 and 100 books finished. To turn off the goal and milestone notices, use **Notices for goals and milestones**.
  - **Finish by a date.** In the book's **More options** menu, select **Set a finish-by date**, or run **Set a finish-by date for this book** from the command palette. Choose a date and optionally the last chapter to read. The book's reading data and the reading history view show the estimated minutes a day needed to finish by the selected date, such as `18 min a day to Jan 31`, based on your reading speed. When you finish the book or reach the end of the chapter you selected, a notice shows **Finish-by goal reached.**
  - **Reading lists**, with the Library on. On a title collection's new **Reading goal** tab, enter the date by which you want to read the books in the collection. The reading history view and the collection's widget show progress, such as `3 of 5 read · 2 left by Jun 30`. A book counts once its title note is marked **read** between the goal's first day and its date, so books that only have a title note, such as print books, also count. A notice shows when you meet the goal.
  - **⏱ Today**, a new progress indicator mode, shows how many minutes you read today, such as `⏱ 12 min today`. With a daily goal, it shows reading minutes against the goal, such as `⏱ 12 of 30 min today`, with a ✓ once you meet it. When you are close to meeting the daily goal, it also shows the estimated time to the end of the chapter based on your reading speed. With no daily goal, it shows the week against a weekly goal, such as `⏱ 1 h 40 of 3 h this week`, or the month if you have only a monthly goal.
  - **Open reading history**, on the ribbon and in the command palette, opens a view of today, your streaks, each goal with its streak and hit rate, each book's finish-by date with the required minutes a day, with **Change** to edit it, the last 30 days, the books you read recently, the books you finished this year and your personal bests. **Year in review** shows a calendar, with a square for each day and a mark on each rest day. Below it are the year's totals. Select a month to see each day's time or mark a day as a rest day.
  - At the top of the book's reading data, below the reading speed, are its finish-by date, whether you are on track since you set it, the dates that you finished the book and the chapters that you have read. **Mark as finished** marks the whole book or the chapters that you select, today or on an earlier day. The **Reading sessions** section lists your time on each device and every day that you read the book. Select a day to see its sessions, or select **Open reading history** to see all your reading. Select **×** beside a session to take its time out of your totals.
  - A Library dashboard can show the reading history view's panel, with a new **Reading history** widget. On its **Properties** tab, choose the parts to show.
  - **A line in your daily note**, off by default. When you close a book, a line such as `- Read 34 min in [[Book]]` goes under **Reading** in that day's daily note, updated in place. Orbis does not create the note, so make it first.
- **Open Orbis menu**, a new command, opens a short menu with **Library**, **Book sources**, **Reading history** and **Orbis settings**. It lists only the capabilities you have enabled. However, **Orbis settings** is always available. On a phone with Obsidian 1.16, which has no ribbon menu, add it to the bottom bar in **Settings → Interface → Navigation** for quick access.

### Changed

- Orbis settings have been reorganized. **Fonts** is now on the **Appearance** settings page, below **Toolbar** and **Reader theme manager**. **Look-up** now comes before **Recall list** in the list of settings pages.
- **Support for Obsidian 1.16's new phone interface.** Obsidian's navigation buttons at the bottom of the screen are now hidden for full-screen dialogs such as **Generate notes** and in **Focus mode**. In **Paged mode** and **Scrolled mode**, the text ends above the buttons. Orbis Reader still works with Obsidian 1.14.4 and later.

### Fixed

- **Tooltip distance** now moves the hints on the progress indicator and on linked vault notes. Before, they showed at the pointer. A recording's **Use for listening** button and the display menu's tabs show one tooltip, not two.
- On a phone or tablet in **Scrolled mode**, you can scroll while selecting text to select more than one screen. Before, the page stayed where the selection began. A selection still stays within one section of the book, and in **Paged mode**, on one page.
- On an iPhone in landscape, **Focus mode** keeps the page clear of both side edges. Before, in **Scrolled mode** a black strip covered the text on the left. In **Paged mode** the Dynamic Island could hide the **‹** arrow.
- On a phone or tablet, Obsidian's bars and tabs come back when you open the Library, your reading history or another tab from **Focus mode**. Before, they stayed hidden. When you return to the book, it is still in **Focus mode**.
- On a phone, you can scroll the Library and a book's reading data clear of Obsidian's navigation bar. Before, the bar covered the end of the page.
- On an iPhone, a book's text now shows at the **Font size** you set. Before, it could show about half as large again until you reloaded Obsidian. If the text looks small now, raise **Font size**.
- **Save as Markdown** no longer puts several chapters of a MOBI or AZW3 book in one note. Before, this could happen if you closed the book just after you opened it for the first time. In any format, opening another book in the same tab too soon could also give it the first book's chapters and locations. Orbis Reader now measures each book again the next time you open it, which corrects any book this affected. Until you open a book again, its **Finish by** goal shows *Gathering data…*, and its reading data shows no chapter total, locations or page numbers.
- The Library now updates when a title note's tags change, or when a title note changes while the Library is behind another tab. Before, a dashboard could stay out of date until you switched to another one and back.
- On Android, the calendar icon in a date field no longer covers the first digit of the date.
- After you edit an entry in the recall list's **Select entries**, keyboard focus returns to that entry. Before, it sometimes did not.

---

## [0.1.11] — 2026-12-12

### Added

- **Commands for settings and menus.** Nineteen new commands let you change a setting or use a menu without leaving the book. You can give each one a hotkey in **Settings → Hotkeys**.
  - For page numbers, **Cycle page numbers or locations** and **Toggle page breaks in the text**.
  - For reading, **Toggle reading progress indicator**, **Toggle page arrows** and **Show what's new**.
  - For the display, **Toggle bold text**, **Cycle hyphenation**, **Toggle page turn animation**, **Switch reader theme** and **Switch font**.
  - For the marks bar, **Look up selection**, **Add note to selection**, **Copy selected text** and **Copy link to selection**.
  - For listening, **Play or pause listening**, **Skip back**, **Skip forward**, **Increase listening speed** and **Decrease listening speed**.
- **Recall list.** Keep the words, names and passages from a book that you want to remember and review them as cards. It is off until you turn it on, in **Setup** or on the new **Recall list** settings page. Update Orbis Reader on all your devices, so an older version does not turn it off again. Select **Add recall entry** in the Look-up dialog, or **Recall** on a mark or a note, to save an entry with its sentence and its definitions. To add a word or a question and answer of your own, select **New entry**. Each book has its own recall list, on a new **Recall list** tab in the Navigator, and it syncs to your other devices with the book.
  - **Review** shows one card at a time. For a word or phrase, the cards are **Definition**, **Fill in the blank**, **Word from definition** and **Multiple choice**. For a passage, they are **Passage recall** and **Hidden words**. A question and answer of your own has a **Question and answer** card.
  - After each card, you select how well you knew the entry. Entries that you know well are shown less often, from a day to 64 days apart.
  - Start a review with **Due today**, **All entries**, **Select entries** or a set that you saved.
  - **Show recall entries** underlines the words and phrases in the book's recall list, and marks its passages with a bar. Select one to open its entry.
  - A new **Recall list** page in settings sets which kinds of card a review uses.
  - **Export recall list** writes the book's entries as a note of cards for the Spaced Repetition plugin. Exporting again adds only the entries that are new since the last time.
  - The book's reading data has a **Recall list** section with each entry and when it is due.
  - Six new commands, **Add or edit recall entry for selection**, **New recall entry**, **Open Recall list tab**, **Review this book's recall list**, **Export recall list** and **Toggle recall entries in the book**.

### Changed

- **Show note icons** is now a setting in **Reading behavior**, set on each device. The toolbar button and the command change the same setting, and every open book follows it. Before, the button changed only the current book.
- **Copy text** and **Copy link to selection** on the marks bar leave the bar open and the text selected, so you can go on to mark the passage or add a note.
- When you cancel the note editor or close the Look-up dialog, the marks bar opens again, and the text is still selected.
- The marks bar hides while the **Navigator**, **Search**, **Listen**, **Display style** or **Annotation marks** is open, and comes back when you close it, if you are still on the same page.
- A note's row on the **Annotations** tab has an **Open note** button that opens the note view, without going to the note in the book.
- The `!readme.md` file in each book's `!orbis-data` folder lists the recall list's files.

---

## [0.1.10] — 2026-11-28

### Added

- **Page numbers** from a book's printed edition. An EPUB book can carry the page numbers of one printed edition. In such a book, Orbis Reader shows them in the progress indicator, such as `📖 p. 24 of 41`, and on the Stats tab, in two new rows, **Page** and **Chapter page**. The Contents tab shows the page where each chapter begins. Page numbers before page 1 show as the book numbers them, often in roman numerals, such as `p. xii`. A book without page numbers shows locations, as before.
- **Page numbers or locations**, in a new **Page numbers** section of **Settings → Orbis Reader → Reading behavior**. Select **Page numbers** (the default), **Locations**, or **Both**, which adds the book's page and the chapter's page to the cycle after the locations.
- **Show page breaks in the text**, in the same section. A small, muted page number, such as `| p. 13 ›`, shows in the text where each page of the printed edition begins. It is off by default.
- **Go to a page.** In a book with page numbers, the Go to bar has a list before the field, set to **Page** or **Location**. With **Page**, type a page number as the book numbers it, such as `12`, `xii` or `p. 12`.
- **`{{page}}`**, a placeholder for notes styles, gives the page of the printed edition, such as `p. 12`, or nothing in a book without page numbers. The `{{link}}` text is the page number, the location or both, as **Page numbers or locations** is set. Reading records have a `page` property.
- **Page numbers on your annotations.** The Annotations tab, reading data and the **Device locations** dialog show the page number of each passage selection, note, bookmark and device, as **Page numbers or locations** is set. Reading data names the printed edition, when the book does.
- **Buttons in the More options menu.** A toolbar button that you hide in settings is now in the reader's **More options** menu, so you can keep the toolbar short without losing the button. On a narrow screen, such as a phone, the buttons that do not fit beside the progress indicator move to the **More options** menu too, the ones next to it first.

### Changed

- **The progress indicator says what a number is.** A location shows as `📖 loc. 3 of 99` instead of `📖 3 / 99`, and a page number as `📖 p. 24 of 41`. Screen readers say "location 3 of 99 in the book".
- **Book locs.** and **Chapter locs.** are renamed **📖 Book position** and **📑 Chapter position**, because they show page numbers or locations. Your choices for them are kept.
- **`{{loc}}` says what it is.** It gives `loc. 51` instead of `51`, and nothing in a book without locations, as `{{page}}` does. A notes style of your own that wrote `loc. {{loc}}` or `loc {{loc}}` is changed to `{{loc}}`, so it does not read `loc. loc. 51`. Other wording, such as `Location {{loc}}`, is left for you to change.
- **The first time you open each book after updating**, Orbis Reader makes its location index again, so that it can find the book's page numbers. This happens once per book.

---

## [0.1.9] — 2026-11-27

### Added

- **Fonts**, a new page in Orbis Reader settings. **Import…** adds a font's TrueType or OpenType files, or the zip file they came in, from your device to a fonts folder in the vault, `!orbis-data/fonts`, so the font reaches your other devices with the rest of the vault. Imported fonts are offered in the **Font** list of display styles. A switch for each font, imported or a system font, shows or hides it in the **Font** list. A font that this device does not have is marked *not on this device*. Changing **Vault folder for fonts** moves the fonts into the new folder.
- **Downloadable fonts**, on the Fonts page. They are OpenDyslexic for readers with dyslexia, Atkinson Hyperlegible for readers with low vision, Lexend, Literata, Source Serif 4 and EB Garamond. Each downloads from Orbis Reader's releases on GitHub with its license, into the fonts folder, and is free to use in a PDF or EPUB you share. Once downloaded, it is listed under **Vault fonts**.
- **Font** for Save as PDF and Save annotations as PDF, on both settings pages and in the dialog. It sets the font for the book's text. The list has the fonts in your vault that a PDF can use, including fonts hidden from the **Font** list of display styles. Text in a face the font does not have, and characters it cannot draw, use the default font.
- **Font** for Save note as EPUB and the folder conversions, on the Save as EPUB settings page and in each dialog's **Book details**. The font's files go into the book, which is set in it. The list has the same fonts as the list for PDFs.
- **What's new**, a button on the last row of Orbis Reader settings, shows the changes in each release. After an update, a notice shows that Orbis Reader was updated, with a link to what is new. Until the next update, its first page names the version before the update and shows every release since, newest first. To stop the notice on a device, uncheck **Show what's new after an update** at the foot of the dialog.

### Changed

- The **Expanded character set** for PDFs (the DejaVu fonts) now downloads into your vault's fonts folder, from Orbis Reader's releases on GitHub, so your sync tool copies it to your other devices. It is listed on the Fonts page, where you can also delete it, and no longer on the Save as PDF settings page. A copy that an earlier version downloaded into the plugin folder is used until the fonts are in the vault, then deleted.
- On a phone or tablet, a swipe that starts on a bar under the toolbar no longer opens Obsidian's side panels or command palette, so a slider or button on the bar can't open a panel by mistake. The bars are the display style bar, the search bar, the Go to bar, the listening bar and the marks bar. A swipe across the ‹ or › page button doesn't open them either. Swipes from the toolbar, and from the edges of the page above and below the page buttons, work as before.
- **Two-column layout** on the display style bar's **Layout** tab is now a labeled switch under **Page turn**, like **Bold text** on the **Font** tab, in place of the icon button beside **Mode**. Like **Page turn**, it shows in **Paged mode** only.
- A slider on the display style bar is longer when a tab's controls are on one line, so **Size** and **Brightness** are easier to set. A tab without room for the longer slider stacks its controls in rows, as the **Font** tab now does on an iPad mini held upright.

### Fixed

- A book's own fonts, and its images that had not loaded yet, could fail to show in the chapter you were reading. Counting locations, searching, reading aloud, exporting and link previews could release files that the open chapter still needed. It happened only sometimes, depending on which finished first.

### Maintenance

- `pnpm build:fonts` builds the zips of the `fonts` release from pinned sources, and pins each zip's size and SHA-256 in `src/font-pins.ts`. The `fonts.yml` workflow builds them on main, checks them against the pins and the zips already in the release, uploads only what the release lacks, and attests every zip.
- The User Guide is checked against this release. Data and Storage now says which downloads are checked against a checksum and when, and the guide describes **Repair** in **Scan annotation data for problems**, the order of marks in copies and generated notes, and the search bar's controls in the order they show.

## [0.1.8] — 2026-11-24

### Added

- **Bold text**, on the display style bar's **Font** tab and in Settings → Appearance. It draws all of the book's text heavier, and words the book makes bold stay bolder.
- **Page turn**, on the display style bar's **Layout** tab and in Settings → Appearance. **Slide** moves the page across as it turns in **Paged mode**; **None**, the default, changes it at once, as before. Pages change at once when the device is set to reduce motion.
- **Character spacing**, **Word spacing** and **Paragraph spacing**, on the display style bar's **Spacing** tab under **More**, and in Settings → Appearance. Each sets the spacing of body text, in percent of the font size, and 0% keeps the book's own spacing. Headings, centered lines and code keep the book's spacing, and character spacing is not added to languages whose letters join, such as Arabic.

### Changed

- The display style bar's **Spacing** tab shows **Margins**, **Line spacing** and **Alignment**. **Hyphenation** is now behind **More**, a second page of the tab, with **Back** in the same place to return. **Spacing** on the tab is now named **Line spacing**.

### Fixed

- Dragging a slider on the display style bar moves it the whole way again where the tab's controls are stacked, as on a phone or in a narrow pane. Since 0.1.7 it moved one step and stopped; tapping along the slider still worked.
- On a phone turned sideways, a tab of the display style bar no longer runs under Obsidian's toolbar at the bottom of the screen. Its controls sit two across, and a tab still taller than the room left stops above the toolbar and scrolls.

## [0.1.7] — 2026-11-24

### Fixed

- Passage selections, notes and bookmarks are now listed in the order they appear in the book. Before, marks close together on a page were listed in the order you made them. This affected generated notes, the copy to clipboard commands, the Saved list in the side panel and the book's data page.
- A mark made just after another is no longer lost. Before, if the book's marks were reloaded between the two saves, the newer mark could be dropped.
- A paragraph marked from the listening player while a recording played, with the mark button set to Paragraph, is now marked in the book. Before, the mark or note was saved but showed nothing. **Scan annotation data for problems** now offers **Repair** for marks and notes saved this way, and puts them back on their paragraph.
- A long chapter that Calibre split into two files is now one chapter in Save as Markdown, Save as PDF and the recording list. Before, the second half was a chapter of its own, named by the chapter and the book's title.
- **Open this link?** now calls a link with a space in its web address's host *Not a valid address* on desktop and Android, and offers only **Cancel**, as on iPhone and iPad. Before, it called the link a web page, showed the space as `%20` and offered **Open**. On every device, the dialog now says *This address can't be opened.* when it offers no **Open**.
- Save as Markdown and Save as PDF, selected soon after a book is first opened, now open their dialog only once Orbis has finished indexing the book. Until then, the notice *Preparing the chapter list…* shows.
- On a phone or in a narrow pane, the display style bar's Theme, Font and Spacing tabs line up their labels, sliders and dropdowns in columns.

## [0.1.6] — 2026-11-21

### Added

- **Hyphenation** in Settings → Appearance and on the display style bar's Spacing tab. It follows the book, hyphenates all body text, or turns hyphenation off. Obsidian on Windows and Linux does not hyphenate words automatically, so On has no effect there.

### Fixed

- On iPad and iPhone, the lines of a book that asks for balanced line breaks now break as they do on other devices. A page no longer ends with a short line that has room for more words.

### Maintenance

- The User Guide's Data and Storage page and the README's Storage and permissions section explain how Orbis Reader uses each item in the Community directory's review.
- The test fixtures for Download test fixtures (dev) are in a release of their own, and each build downloads the fixtures from its own commit. A release of Orbis Reader holds only the three files Obsidian installs.

## [0.1.5] — 2026-11-21

### Changed

- The squiggle in mark samples is drawn as a zigzag, as it is in the book.

### Maintenance

- Changes to Orbis Reader's stylesheet for the Community directory's review. Everything else looks and works as before.

## [0.1.4] — 2026-11-20

### Maintenance

- The reader engine, foliate-js, now comes from Orbis's own fork of it, [rastewart/foliate-js](https://github.com/rastewart/foliate-js), instead of a copy kept in this repository. The Community directory's checks of the repository are then of Orbis's own code. Books look and work as before.
- Small changes to how Orbis adds elements to a book's pages, for the Community directory's review. Books look and work as before.

## [0.1.3] — 2026-11-20

### Added

- On a touch screen, a swipe turns the page in a CBZ book and in a fixed-layout EPUB. In a right-to-left book, such as manga, it turns in the book's own direction.

### Changed

- In a CBZ book or a fixed-layout EPUB, **Two-column layout** decides whether you see two pages side by side or one page at a time. Before, two pages showed whenever the reading area was wider than it is tall, with the setting on or off.

### Fixed

- A book's cover, and any other picture drawn the same way, is no longer stretched out of shape when one column fills a wide pane. This happened with covers made by Calibre.
- A book opened at its cover no longer shows the cover pushed sideways, sometimes almost off the page, until you turn a page.

## [0.1.2] — 2026-11-19

### Changed

- The About dialog shows a build ID in place of the build time and commit. The same release always shows the same ID.

### Maintenance

- Small changes to the book renderer for the review of the Obsidian Community directory. Books look and work as before.

## [0.1.1] — 2026-11-19

### Fixed

- On iPhone and iPad with iOS or iPadOS earlier than 16.4, Orbis Reader could not load: two patterns it uses on a book's styles were written in a way those versions cannot read.

### Maintenance

- Small changes to the book renderer for the review of the Obsidian Community directory. Books look and work as before.

## [0.1.0] — 2026-11-18

The first release of Orbis Reader, an ebook reader for your vault on computers, tablets and phones. It needs Obsidian 1.14.4 or later.

### Added

- **Collect:** Open EPUB, MOBI, AZW3, FB2 and CBZ files. Browse, search and download books from Project Gutenberg, your own Calibre server and other OPDS catalogs. Turn a note, a web clipping or a folder of notes into a book.
- **Organize:** Turn on the library to get a title note for each book, and catalog every book in your vault in one pass, with covers. Track each book's reading status, your rating and when you finished it, and design dashboards that show your books as lists, covers or tables.
- **Read:** Combine fonts, reader themes, spacing and layout into display styles. Read in pages, as one scroll or in two columns, or with everything but the book hidden in Focus mode. Jump to a chapter, a location or a percentage and go back after a jump, preview footnotes and zoom into images. See your progress, the time left and your reading speed, and pick up where you left off in every book.
- **Explore:** Look up a word in offline dictionaries (Webster's 1913 and Open English WordNet), in your vault or on the web. Search a book's text and your annotations.
- **Listen:** Hear any book read aloud by natural-sounding voices that run on your device and work offline, with the text highlighted as it is read. Use the full-screen player, change the speed, and lock the controls with Pocket mode. Mark a passage, add a note or set a bookmark while you listen. Record a book to MP3 on your device or with your own Kokoro server, combine recordings and live voices in a mix, and teach voices how to say names and terms.
- **Annotate:** Bookmark your place, mark passages and attach notes. Give each annotation a mark that says what it means to you, with its own highlighter color, underline or other treatment, and badge, and keep presets of marks for different kinds of books.
- **Connect:** Turn on reading records for a vault note for every annotation, kept up to date as you read, with generated Obsidian Bases. Generate notes of your annotations or a chapter outline, and merge in later changes. Link to any passage from any note, and convert a book's text to Markdown.
- **Share:** Save a book as a PDF with your marks and notes, or a PDF digest of your annotations. Save a book as Markdown, or your notes as an EPUB. On a computer, export a file outside the vault; on a phone or tablet, share it.
- **Foundations:** Turn on only the features you want from the Setup page, and bind any command to a hotkey. Use the same vault on several devices with the sync you already have, sharing your reading location and your settings. No accounts, ads or telemetry: your book files are never changed, and your data stays in plain files in your vault.
