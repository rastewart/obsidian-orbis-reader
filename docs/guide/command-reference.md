# Command Reference

← [User Guide](README.md)

---

## Overview

This page lists every Orbis Reader command in the Obsidian command palette, except the developer commands, which are for testing and debugging. You can run each command from the palette, and you can give each command a hotkey.

Most commands are for the book that is open in the active pane. The palette shows a command only when it can run. The recall list commands show only while the recall list is turned on. See [Turn on the recall list](recall-list.md#turn-on-the-recall-list). The commands for Reading streaks and goals show only while it is turned on. See [Turn on reading streaks and goals](reading-streaks-and-goals.md#turn-on-reading-streaks-and-goals).

---

## Run a command

1. Press `Ctrl/Cmd+P` to open the command palette.
2. Type a part of the command name.
3. Select the command.

In the command palette, each command name starts with **Orbis Reader:**.

---

## Set a hotkey for a command

1. Go to **Settings → Hotkeys**.
2. In the search field, type `Orbis Reader`.
3. Next to the command, select **+**.
4. Press the key combination.

A hotkey for a reader command works only when a book is open in the active pane.

---

## Global commands

You can run these commands when no book is open, except where the table gives a condition.

| Command | What it does |
|---|---|
| Open Orbis menu | Opens a short menu of the main parts of Orbis Reader. See [The Orbis menu](#the-orbis-menu) |
| Open book | Opens the active book file in a new pane. Available when a book file is active |
| Switch display style | Opens a list of your display styles, which you can search. Available when a book is open in any pane |
| Switch reader theme | Opens a list of the reader themes that the **Reader theme** list offers, which you can search. Available when a book is open in any pane |
| Switch font | Opens a list of the fonts that the **Font** list offers, which you can search. Available when a book is open in any pane |
| Cycle page numbers or locations | Changes **Page numbers or locations** to the next value: **Page numbers**, **Locations**, then **Both**. A notice shows the new value. See [Page numbers](reading-progress.md#page-numbers) |
| Toggle page breaks in the text | Enables or disables **Show page breaks in the text**. Page breaks do not show when **Page numbers or locations** is set to **Locations**, and a notice is displayed |
| Toggle toolbar progress indicator | Shows or hides the progress indicator on the toolbar. In Focus mode, a notice shows the change |
| Toggle focus mode progress indicator | Shows or hides the progress indicator in Focus mode. Outside Focus mode, a notice shows the change |
| Toggle page arrows | Shows or hides the ‹ and › at the edges of the page |
| Toggle link preview | Enables or disables Link preview on this device. When it is enabled, selecting a link to another place in the book shows a preview first |
| Manage annotation presets… | Opens the **Marks manager** on the **Presets** tab |
| Show pronunciation glossary… | Opens the **Pronunciation glossary** dialog |
| Browse book sources | Opens the list of your OPDS feeds. Available when Book sources is enabled on this device |
| Open reading history | Opens the reading history view, with today, your streaks, your reading goals, your finish-by dates, the last 30 days, the books you read recently and finished this year, your reading lists, your personal bests and a year in review. See [The reading history view](reading-streaks-and-goals.md#the-reading-history-view) |
| Toggle today as a rest day | Marks today as a rest day, so it doesn't break your streaks, or unmarks it. Shown while Reading streaks and goals is turned on. See [Mark rest days](reading-streaks-and-goals.md#mark-rest-days) |
| Mark rest days | Opens the **Mark rest days** dialog, where you mark or unmark days in the past or up to a year ahead. Shown while Reading streaks and goals is turned on. See [Mark rest days](reading-streaks-and-goals.md#mark-rest-days) |
| About Orbis Reader | Opens the **About Orbis Reader** dialog, which shows the version and the build |
| Show what's new | Opens **What's new**, which lists the changes in each release |

Link preview works for links to other places in the book, in every book format. A link to a website or another URL shows **Open this link?** instead, whether Link preview is on or off. See [Links that leave the book](reading-a-book.md#links-that-leave-the-book).

### The Orbis menu

**Open Orbis menu** opens a menu with these items:

- **Library**, when Library dashboards is enabled.
- **Book sources**, when Book sources is enabled on this device.
- **Reading history**, when Reading streaks and goals is turned on.
- **Orbis settings**, always.

### Add Orbis to a phone's bottom bar

On a phone, Obsidian 1.16 and later has no ribbon menu while **Native interface** is on. You can add the Orbis menu to the bottom bar instead:

1. In Obsidian, go to **Settings → Interface → Navigation**.
2. Add the command **Orbis Reader: Open Orbis menu**. Its icon is an open book in a ring.
3. Drag it to the position that you want. Buttons that do not fit go in the **•••** menu.

To open one part directly, add its command instead, such as **Open the library**, **Open reading history** or **Browse book sources**.

---

## Note commands

These commands are available when a Markdown note is active.

| Command | What it does |
|---|---|
| Read in Orbis Reader | Converts the active note into an EPUB and opens it. See [Read in Orbis Reader](read-in-orbis-reader.md) |
| Save note as EPUB… | Opens the dialog that converts the active note into an EPUB |

These two commands are also in the Files pane's context menu for a note. To convert a folder of notes, right-click or long-press the folder in the Files pane. Then select **Save folder as EPUB** or **Save folder notes as EPUBs**. These two items are not in the command palette.

---

## Library commands

These commands are available when Library dashboards is enabled. All of them, except **Open the library** and **Mark this note as a title note**, need an active book file.

| Command | What it does |
|---|---|
| Open the library | Opens the Library view |
| Catalog this book | Makes a title note for the active book. Available when the book has no title note |
| Open title note | Opens the active book's title note beside the book. Available when the book has a title note |
| Set reading status | Opens a dialog to set the reading status of the active book. Makes a title note if the book has none |
| Rate this book | Opens a dialog to set the rating of the active book. Makes a title note if the book has none |
| Take the cover from this book again | Saves the cover image from the book file again. Available when the book has a title note |
| Replace the cover with a generated one | Replaces the book's cover with a cover made from its title and author. Available when the book has a title note |
| Mark this note as a title note | Adds `orbis_note: title` to the active note's properties. Available when the note has a `title` property and is not a library note |

---

## Reader commands

These commands are available only when a book is open in the active pane. They do not show in the command palette when another pane is active.

### Navigation

| Command | What it does |
|---|---|
| Go to next page | Goes to the next page |
| Go to previous page | Goes to the previous page |
| Go to next chapter | Goes to the start of the next chapter in the book's contents |
| Go to previous chapter | Goes to the start of the previous chapter in the book's contents |
| Go back | Goes back to where you were before you followed a link or jumped to a chapter |
| Go forward | Goes forward again after **Go back** |
| Clear navigation history | Clears the book's back and forward history for this session, and hides the back and forward buttons |
| Go to location | Opens the Go to bar, where you enter a location number or a percentage of the book. In a book with page numbers, you can enter a page number |
| Toggle scrolled mode | Switches between **Paged mode** and **Scrolled mode**. Books with a fixed layout, such as CBZ books, do not have **Scrolled mode** |
| Toggle auto-scroll | Opens or closes the auto-scroll bar, which moves the text up while you read. Works in **Scrolled mode**. Opening the bar does not start the text. See [Auto-scroll](reading-a-book.md#auto-scroll) |
| Play or pause auto-scroll | Moves the text or pauses it. If the auto-scroll bar is closed, opens it and starts the text. Works in **Scrolled mode** |
| Increase auto-scroll speed | Increases the speed by 25 words per minute (wpm), to a maximum of 800. A notice shows the new speed |
| Decrease auto-scroll speed | Decreases the speed by 25 wpm, to a minimum of 50. A notice shows the new speed |
| Toggle reading ruler | Turns the reading ruler on or off. It keeps a few lines clear and dims the rest of the page. Works in **Scrolled mode**. See [Reading ruler](reading-a-book.md#reading-ruler) |
| Cycle reading ruler height | Changes how many lines are clear to the next value: **1 line**, **3 lines**, **5 lines**, **7 lines**, then **9 lines**. A notice shows the new value |
| Cycle reading ruler dimming | Changes how much the rest of the page is dimmed to the next value: **Light**, **Medium**, then **Strong**. A notice shows the new value |
| Cycle reading ruler handle | Changes the side that the ruler's handle is on to the next value: **Off**, **Left**, then **Right**. A notice shows the new value |

**Go to location** accepts a location number only after the location index is made. A percentage works at any time.

### Listening

| Command | What it does |
|---|---|
| Toggle listening bar | Opens or closes the listening bar. Opening the bar does not start the audio |
| Toggle full-screen audio player | Opens the full-screen audio player. If the player is open, closes the player and the listening bar |
| Lock listening controls | Locks the controls of the full-screen audio player for Pocket mode. Run it again, or slide the lock up, to unlock. Available while the listening bar or the full-screen audio player is open |
| Set sleep timer… | Opens the **Sleep timer** dialog, where you set when the audio pauses by itself. Available while the listening bar or the full-screen audio player is open, except in Pocket mode. See [Set a sleep timer](listening.md#set-a-sleep-timer) |
| Choose listening voice… | Opens the **Voice and source** dialog |
| Manage recordings and mixes… | Opens the **Recordings and mixes** dialog for the book |
| Select marks for listening and notes | Opens the **Marks for listening and notes** dialog. It sets the mark that a new note gets, and the mark that the full-screen audio player applies |
| Play or pause listening | Starts or pauses the audio. If the listening bar is closed, opens it and starts the audio |
| Skip back | Goes back by the **Rewind button** distance. Available after the audio has started |
| Skip forward | Goes forward by the **Forward button** distance. Available after the audio has started |
| Increase listening speed | Increases the speed by 0.1×, to a maximum of 3×. A notice shows the new speed |
| Decrease listening speed | Decreases the speed by 0.1×, to a minimum of 0.5×. A notice shows the new speed |

The full-screen audio player shows the cover, a progress bar, the chapter skip buttons, and buttons for marks, notes and bookmarks.

### Display

| Command | What it does |
|---|---|
| Increase font size | Increases the font size by 10%, to a maximum of 300% |
| Decrease font size | Decreases the font size by 10%, to a minimum of 80% |
| Increase brightness | Increases the brightness of the book by 10%, to a maximum of 100% |
| Decrease brightness | Decreases the brightness of the book by 10%, to a minimum of 20% |
| Increase line spacing | Increases the line spacing by 0.1, to a maximum of 3.0 |
| Decrease line spacing | Decreases the line spacing by 0.1, to a minimum of 1.0 |
| Increase text margins | Increases the side margins by 1%, to a maximum of 12% |
| Decrease text margins | Decreases the side margins by 1%, to a minimum of 0% |
| Cycle text alignment | Changes the body text alignment to the next value: **Follow the book**, **Left**, then **Justified**. A notice shows the new value |
| Toggle column layout | Switches between one column and the two-column layout. Has no effect in **Scrolled mode** |
| Toggle bold text | Enables or disables **Bold text** |
| Cycle paragraph indent | Changes **Paragraph indent** to the next value: **Follow the book**, **None**, **Small**, **Medium**, then **Large**. A notice shows the new value |
| Cycle hyphenation | Changes **Hyphenation** to the next value: **Follow the book**, **On**, then **Off**. A notice shows the new value, with a warning when this device cannot hyphenate words |
| Toggle page turn animation | Switches **Page turn** between **None** and **Slide**. A notice shows the new value. Available in **Paged mode** |
| Toggle focus mode | Enables or disables Focus mode. See the next paragraph |

**Cycle text alignment** does the same as **Alignment** in the display style bar.

Focus mode hides the toolbar. On a phone or tablet, it also hides Obsidian's tabs, the header above the book and the mobile navigation bars. The book fills the screen. On a desktop, Obsidian's tabs and header stay. To exit Focus mode, run **Toggle focus mode** again, or select the exit button in the top-right corner.

### Bookmarks and marks

| Command | What it does |
|---|---|
| Toggle bookmark on current location | Adds a bookmark at the current location. If the location has a bookmark, removes it |
| Toggle note icons | Shows or hides the note icons in the right margin |
| Toggle recall entries in the book | Shows or hides the book's recall entries in its text, in every book on this device. The **Recall list** tab and **Settings → Orbis Reader → Reading behavior → Show recall entries** have the same switch |
| Annotation marks for this book… | Opens the **Marks manager** on the **This book** tab |
| Copy link to current location | Copies an `obsidian://orbis-nav` deep link to your reading location. See [Deep Links](deep-links.md) |
| Copy passage selections to clipboard | Copies all passage selections in the book as plain text |
| Copy notes to clipboard | Copies all annotation notes in the book as plain text |
| Copy bookmarks to clipboard | Copies all bookmarks in the book as plain text |

### Navigator

| Command | What it does |
|---|---|
| Open Contents tab | Opens the **Navigator** on the Contents tab |
| Fix table of contents… | Finds the chapters in the book's text, then opens a dialog where you check the new table of contents. Offered in an EPUB book. See [Table of contents repair](reading-a-book.md#table-of-contents-repair) |
| Restore original table of contents | Goes back to the book's own table of contents. Offered after you fix it |
| Open search | Opens the search bar and puts the cursor in the query field |
| Open Annotations tab | Opens the **Navigator** on the **Annotations** tab, which lists the book's annotations |
| Open Linked vault notes tab | Opens the **Navigator** on the Linked vault notes tab, which lists the vault notes that link to the book |
| Open Stats tab | Opens the **Navigator** on the Stats tab |
| Open Recall list tab | Opens the **Navigator** on the Recall list tab, which lists the book's recall entries |
| New recall entry | Opens the editor for a recall entry of your own, a word or phrase or a question and answer, as the Recall list tab's **New entry** button does. The entry is listed at your current page |
| Review this book's recall list | Opens a review of the book's recall entries, as the Recall list tab's **Review** button does. On the start page, select **Due today**, **All entries**, **Select entries** or a saved set. Offered when the book has an entry that can be reviewed. See [Recall List](recall-list.md#review) |
| Export recall list… | Opens the dialog that writes the book's recall entries as a note of cards for the Spaced Repetition plugin. Also in the reader's **⋯** menu. Offered when the book has an entry. See [Recall List](recall-list.md#export-to-spaced-repetition) |

### Marking from the keyboard

Use these commands to select and mark text without a pointer. Give each one a hotkey. [Marks and Notes](marks-and-notes.md) shows how they work together.

| Command | What it does |
|---|---|
| Select sentence | Selects the sentence at your reading location and opens the marks bar |
| Select previous sentence | Moves the selection back one sentence |
| Select paragraph | Selects the paragraph at your reading location |
| Extend selection by a sentence | Adds the next sentence to the selection |
| Shrink selection by a sentence | Removes one sentence from the selection |
| Clear selection | Clears the selection and closes the marks bar |
| Apply mark 1 … Apply mark 9 | Applies that mark on the marks bar to the selection, counting from the left |
| Apply no mark (note editor) | Selects **Unmarked** in the note editor, so the note has no mark in the text |
| Go to next mark or note / Go to previous mark or note | Goes to the next or previous passage selection or annotation note, and selects it |
| Go to next passage selection / Go to previous passage selection | Goes to the next or previous passage selection, and selects it |
| Go to next note / Go to previous note | Goes to the next or previous annotation note, and selects it |
| Delete the selected mark or note | Deletes the selected passage selection or annotation note. See the next paragraph |

**Delete the selected mark or note** deletes an annotation that you selected in the book, or that you went to with the commands above. If **Confirm before deleting notes** is enabled, you confirm before an annotation note is deleted. If nothing is selected, a notice shows. Pressing **Delete** or **Backspace** while a passage selection's marks bar or a note's note view is open does the same thing, with no hotkey to set up. See [Mark from the keyboard](marks-and-notes.md#mark-from-the-keyboard).

### Acting on the selection

These commands do what the buttons on the marks bar do, for the text that you selected. If nothing is selected, a notice is displayed. Some buttons are not on the marks bar for every selection. For example, text that is already marked has no **Add note** button, and the command shows a notice.

| Command | What it does |
|---|---|
| Look up selection | Opens **Look up** for the selected text |
| Add note to selection | Opens the note editor for the selected text |
| Add or edit recall entry for selection | Adds the selected text to the book's recall list, as **Add recall entry** in **Look up** does. If no dictionary has it, the entry editor opens so that you can add a definition or a question. If the selection is already in the list, its entry opens |
| Copy selected text | Copies the selected text |
| Copy link to selection | Copies an `obsidian://orbis-nav` deep link to the selected text. See [Deep Links](deep-links.md) |

### Exports

These commands write the book's annotations to other places. See [Exporting and Converting with Orbis Reader](exporting-and-converting.md) to choose one.

| Command | What it does |
|---|---|
| Open notes | Opens the book's notes file. If the book has no notes file, opens the **Generate notes** dialog |
| Generate notes… | Opens the **Generate notes** dialog, where you make or update a notes file. Works on a book with no annotations |
| Save annotations as PDF… | Opens the dialog that writes a digest of the book's passage selections and annotation notes as a PDF. Available when the book has a passage selection or an annotation note |
| Write this book's reading record… | Writes or updates the reading records for all of the book's annotations. Shows how many notes were added and updated |
| Reading record for this book… | Opens the **Reading record settings** dialog for the book |
| Remove records of deleted content… | Opens a dialog that lists the book's reading records whose annotations were deleted, so you can remove them |

A digest does not include bookmarks. If the book has only bookmarks, **Save annotations as PDF** is not in the command palette.

If the book does not use reading records yet, **Write this book's reading record** opens the **Reading record settings** dialog first. If no folder for reading records is set, it prompts you for one.

### Conversions

These commands convert the book itself into another format.

| Command | What it does |
|---|---|
| Save as Markdown… | Opens the dialog that converts the book's text into vault notes: one note, or a folder with one note per chapter |
| Save as PDF… | Opens the dialog that converts the book into a PDF, with your marks shown where you made them. Available for every book. To get a PDF without marks, disable **Include marks and notes** |

### Reading progress

| Command | What it does |
|---|---|
| Cycle reading progress display | Changes the progress indicator to the next enabled mode. After the last mode, the indicator is blank, then the cycle starts again |
| Show reading locations on all devices | Opens the **Device locations** dialog, which shows the reading location of this book on each device |
| Set a finish-by date for this book | Opens a dialog where you set a date to finish the book by and the chapter it runs to, or clear the goal. See [Finish a book by a date](reading-streaks-and-goals.md#finish-a-book-by-a-date) |
| Mark chapter as read | Counts the chapter you are in as read today, or takes the mark off. Shown while Reading streaks and goals is turned on and the page is in a chapter. See [Mark a chapter as read](reading-streaks-and-goals.md#mark-a-chapter-as-read) |
| Mark this book finished | Adds today's date to the dates that you finished the book. With the Library on, it also marks the book's title note **read**. Shown while Reading streaks and goals is turned on. See [Finished books](reading-streaks-and-goals.md#finished-books) |

The progress indicator modes show the book or chapter as a percentage, as locations, or as time remaining.

### Book data

| Command | What it does |
|---|---|
| Show reading data for this book | Opens the reading data of the book's .orbis file: the cover, reading activity, contents, passage selections, notes and linked vault notes. With the recall list or Reading streaks and goals turned on, it also shows the book's recall list, or the chapters you have read and your reading sessions |
| Scan annotation data for problems | Opens the **Annotation data check** dialog. It lists passage selections and annotation notes that cannot be shown or gone to, and you can remove them. For those marked *can be repaired*, **Repair** puts them back where they were made |

**Scan annotation data for problems** finds annotations with a broken range, and exact duplicates. Some annotations with a broken range can be repaired. These are marks and notes made from the full-screen audio player while a recording played, with **How much the mark button marks** or **How much the note button captures** set to **Paragraph**, before version 0.1.7. They were saved but did not show. **Repair** puts each one back on its paragraph, with its mark and note.

### Advanced

| Command | What it does |
|---|---|
| Toggle debug log | Shows or hides the debug log over the book |
| Toggle debug button | Shows or hides the debug button over the book. The button is hidden by default |
| Toggle writing the debug log to a note | Starts or stops writing the debug log to a new note for each launch of Obsidian, in the `Orbis debug logs` folder |
| Toggle developer options | Shows or hides developer commands in the command palette, and developer settings |

A debug log note stays in the vault after Obsidian closes, and you can read it on another device. You can run **Toggle debug button**, **Toggle writing the debug log to a note** and **Toggle developer options** when no book is open.

---

## See also

- [Reading a Book](reading-a-book.md): describes the reader, the toolbar and Focus mode
- [Marks and Notes](marks-and-notes.md): describes how to mark passages and write notes, including from the keyboard
- [Listening](listening.md): describes the listening bar and the full-screen audio player
- [Exporting and Converting with Orbis Reader](exporting-and-converting.md): compares the export and conversion commands
- [Troubleshooting](troubleshooting.md): lists problems and their fixes
