# Settings Reference

← [User Guide](README.md)

---

## Overview

This page lists every Orbis Reader setting, page by page. The settings are in **Settings → Orbis Reader**.

---

## Open the settings

1. Open Obsidian's settings.
2. Under **Community plugins**, select **Orbis Reader**.

You can also select the button with the gear icon next to Orbis Reader in the list of installed community plugins.

---

## Find a setting

1. Open Obsidian's settings.
2. In the search field at the top of the settings window, type the name of the setting.

The results include the matching Orbis Reader settings.

---

## Settings pages

The Orbis Reader settings open on a list of thirteen pages. Each row describes what its page contains. The last row shows the version of the plugin. Its **What's new** button shows the changes in each release, and its **User guide** button opens this guide in your browser.

| Page | What it contains |
|---|---|
| [Setup](#setup) | The tasks that enable each feature, with a count of the tasks that are done |
| [Appearance](#appearance) | How books look, the buttons on the reader's toolbar and the fonts that the **Font** list offers |
| [Reading behavior](#reading-behavior) | How the reader behaves while you read, and the progress indicator |
| [Listening](#listening) | Voices, playback, the full-screen audio player and the pronunciation glossary |
| [Annotations](#annotations) | Marks, reading records, and saving annotations as Markdown or PDF |
| [Look-up](#look-up) | Offline dictionaries, the sections of the Look-up dialog, and search destinations |
| [Recall list](#recall-list) | Which cards a review shows, the sentences Fill in the blank uses and the export for Spaced Repetition |
| [Reading streaks and goals](#reading-streaks-and-goals) | Tracking your reading each day, streaks, reading goals and pausing when idle |
| [Library dashboards](#library-dashboards) | Title notes, covers, dashboards, collections and properties |
| [Book sources](#book-sources) | OPDS feeds and the folder for downloaded books |
| [Conversions](#conversions) | Converting books and Obsidian notes to Markdown, PDF and EPUB |
| [Devices](#devices) | Using the same vault on more than one device |

Features such as Library dashboards, Reading records and Listening are optional. You can read books when none of them is enabled. To enable a feature, use the **Setup** page.

Some settings are shared with your other devices, and some apply only to the device you set them on. See [Sync and Devices](sync-and-devices.md#settings-shared-between-devices).

### What's new

**What's new** opens a dialog of the changes in each release, starting with the version that is installed. **Newer** and **Older** move between releases. In a beta, the first release is the version that the beta leads up to, marked **Not released yet**.

After an update, a notice shows that Orbis Reader was updated. If you use the vault on more than one device, it also reminds you to update the others. Select **See what's new** in the notice to open the dialog. To stop the notice on this device, uncheck **Show what's new after an update** at the bottom of the dialog.

After an update, the dialog's first page names the version before the update and the version after it. It shows every release since the earlier one, newest first. **Older** then goes to the release before the update. The first page stays the same until the next update, however you open the dialog. A beta's notes include everything since the release before it.

---

## Setup

The **Setup** page lists the features that you can enable, with one task for each feature. On the main settings page, the **Setup** row shows how many tasks are done, for example "3 of 9".

At the top of the page are **Reader theme**, **Font size** and **Preview** from the **Appearance** page. They change the display style that is in use, so that you can make the text easy to read first.

| Task | Button | What it does |
|---|---|---|
| **Book sources** | **Set up** | Enables book sources and prompts you for the folder for downloaded books |
| **Look-up** | **Download** | Downloads the offline dictionaries |
| **Library dashboards** | **Set up** | Enables the library and prompts you for the folders for title notes and covers |
| **Recall list** | **Enable** | Turns on the recall list. See [Recall List](recall-list.md#turn-on-the-recall-list) |
| **Reading streaks and goals** | **Enable** | Turns on Reading streaks and goals. See [Reading Streaks and Goals](reading-streaks-and-goals.md#turn-on-reading-streaks-and-goals) |
| **Reading records** | **Set up** | Enables reading records and prompts you for their folder |
| **Listening** | **Choose** | Opens a dialog where you preview and select a voice for this device |
| **Expanded PDF character set** | **Download** | Downloads the fonts that PDFs need to show more than about 220 characters, into your vault's fonts folder |
| **Devices** | **Set up** | Opens a dialog where you name this device and select what it shares with your other devices |

Each task has a description. A task that downloads something shows its size. When a task is done, it shows **Ready**.

If Orbis Reader configuration sharing is enabled, the **Library dashboards**, **Recall list**, **Reading streaks and goals** and **Reading records** tasks show **Ready** on your other devices. The **Expanded PDF character set** task shows **Ready** on each device that your sync tool has copied the fonts to. You do the other tasks on each device.

---

## Appearance

These settings are in **Settings → Orbis Reader → Appearance**. They change how books look, the buttons on the reader's toolbar and the fonts that you can read in.

Most settings on this page change the display style that is selected in **Display style**. For example, if the display style *Night* is selected and you change the font, you change *Night*. See [Display Settings](display-settings.md).

| Setting | What it does |
|---|---|
| **Toolbar** | Opens the [Toolbar](#toolbar) page |
| **Reader theme manager** | Opens a page where you select which reader themes the **Reader theme** dropdown lists, set their order, and make your own. See [Display Settings](display-settings.md) |
| **Fonts** | Opens the [Fonts](#fonts) page |
| **Tooltip distance** | Sets how far Orbis Reader's tooltips show below a control. The minimum is Obsidian's own distance. Increase it if a large pointer covers the text of a tooltip. To check the distance, hover over **Sample**. Obsidian's own tooltips do not change. Shown on desktop only |
| **Display style** | Selects the display style that you edit. Also creates, renames and deletes display styles |
| **Reader theme** | Sets the colors of books. The options are **Match light or dark mode**, **Match Obsidian's theme**, and the reader themes that are enabled in the **Reader theme manager** |
| **Brightness** | Dims the page without changing the brightness of your screen, from 20% to 100% |
| **Reading mode** | Sets **Paged mode** or **Scrolled mode** |
| **Two-column layout** | Shows two columns when the window is wide enough. In a CBZ book or a fixed-layout EPUB, shows two pages side by side when the reading area is wider than it is tall. Hidden in **Scrolled mode** |
| **Page turn** | Sets how a page turns in **Paged mode**. The values are **None** and **Slide**. Hidden in **Scrolled mode** |
| **Text margins** | Sets the space around book text, from 0% to 12% |
| **Line spacing** | Sets the space between lines, from 1.0× to 3.0× |
| **Text alignment** | Sets the alignment of body text: **Follow the book**, **Left** or **Justified** |
| **Character spacing** | Adds space between letters, from 0% to 25% of the font size. 0% keeps the book's spacing |
| **Word spacing** | Adds space between words, from 0% to 50% of the font size. 0% keeps the book's spacing |
| **Paragraph spacing** | Sets the space between paragraphs, from 0% to 200% of the font size. 0% keeps the book's spacing |
| **Paragraph indent** | Sets the indent at the start of each paragraph. The values are **Follow the book**, **None**, **Small**, **Medium** and **Large** |
| **Hyphenation** | Sets whether long words break across lines with a hyphen. The values are **Follow the book**, **On** and **Off** |
| **Font** | Sets the font for book text. The list offers the fonts that are switched on in [Fonts](#fonts) |
| **Font size** | Sets the size of book text, from 80% to 300% |
| **Bold text** | Draws the book's text heavier. Words the book makes bold stay bolder |
| **Preview** | Shows a sample of book text with your changes |

**Tooltip distance**, **Brightness**, **Text margins**, **Line spacing**, **Character spacing**, **Word spacing**, **Paragraph spacing** and **Font size** have a slider and a number field.

The display style bar in the reader has the same controls. A change in one place also changes the other.

**Toolbar**, **Reader theme manager**, **Fonts** and **Tooltip distance** are not part of the display style.

### Toolbar

These settings are in **Settings → Orbis Reader → Appearance → Toolbar**. A preview at the top shows the toolbar on this device, and the buttons that are in the reader's **More options** menu instead.

Under the preview, the page lists the buttons from left to right. Each row has a switch that shows or hides its button. To move a button, drag its row by the handle or select the arrows. All are on by default except **Auto-scroll**, **Reading ruler**, **Go to location** and **Scrolled mode**.

| Row | What it shows or hides |
|---|---|
| **Navigator** | The **Navigator** button |
| **Search in book** | The **Search in book** button |
| **Bookmark** | The **Bookmark this location** button |
| **Listen** | The **Listen** button |
| **Auto-scroll** | The **Auto-scroll** button, which opens the auto-scroll bar in Scrolled mode. See [Auto-scroll](reading-a-book.md#auto-scroll). Off by default |
| **Reading ruler** | The **Reading ruler** button, which turns the reading ruler on and off in Scrolled mode. See [Reading ruler](reading-a-book.md#reading-ruler). Off by default |
| **Go to location** | The **Go to location** button, which opens the Go to bar. See [Go to a page, a location or a percentage](reading-a-book.md#go-to-a-page-a-location-or-a-percentage). Off by default |
| **Note icons** | The **Toggle note icons** button |
| **Scrolled mode** | The **Scrolled mode** button, which changes between Paged mode and Scrolled mode. See [Paged mode and Scrolled mode](reading-a-book.md#paged-mode-and-scrolled-mode). Off by default |
| **Display style** | The **Display style** button |
| **Annotation marks** | The **Annotation marks** button, which opens the marks for this book's passage selections and notes |
| **Focus mode** | The **Focus mode** button, which turns Focus mode on and off |

A button that is off is in the reader's **More options** menu. To take it out of the menu too, turn it off under **In the More options menu**, at the end of the page. That list has only the buttons that are off. You can still run a hidden button's command from the command palette.

The order of the list also sets the order of these buttons in the **More options** menu. A button that is on but does not fit on a narrow screen is always in the menu. See [Buttons that are not on the toolbar](reading-a-book.md#buttons-that-are-not-on-the-toolbar).

To move or hide the progress indicator, see [Reading progress indicator](#reading-progress-indicator).

### Fonts

These settings are in **Settings → Orbis Reader → Appearance → Fonts**. They set where fonts are kept, add fonts from your device, and set which fonts the **Font** list for reading offers.

| Setting | What it does |
|---|---|
| **Vault folder for fonts** | Sets the folder for the fonts that you import. The default is `!orbis-data/fonts`. When you change the folder, Orbis Reader moves the fonts and their license files into it. Other files stay where they are |
| **Import fonts** | **Import…** opens your device's file picker. Select the TrueType or OpenType files (`.ttf` or `.otf`) of a font, or the zip file that you downloaded them in |
| **Vault fonts** | Lists each font in the fonts folder with the faces it has, and a line of sample text in the font. The trash button moves the font's files to the trash, and the font's folder if it contains nothing else. The switch shows or hides the font in the **Font** list |
| **System fonts** | Lists the fonts that come with devices, in alphabetical order, with a line of sample text in each font. Each shows whether this device has the font. The switch shows or hides the font in the **Font** list |
| **Downloadable fonts** | Lists the open source fonts that Orbis Reader offers and that are not in your vault, with what each is for and its size. A font that is missing a face, or has a damaged file, is listed too. **Download** puts the font in the fonts folder. See [Downloading a font](#downloading-a-font) |

All fonts are shown in the **Font** list by default. A font that is in use stays in the list when you hide it.

#### Importing a font

A font usually has four files, one for each face. The faces are Regular, Italic, Bold and Bold Italic. Select all four at once in the file picker, or select the zip file that the font came in. Before it copies the files, Orbis Reader shows each font with the faces that it found:

- A font needs a Regular face. Without one, the font is not imported.
- A font without an Italic, Bold or Bold Italic face is imported. Text in a missing face is drawn by slanting or thickening Regular.
- A file that is not a TrueType or OpenType font is not imported. Web fonts (`.woff` and `.woff2`) and font collections (`.ttc`) are not imported.
- From a zip file, Orbis Reader takes the `.ttf` and `.otf` files in any of its folders, and the font's license file, such as `OFL.txt`. Other files in the zip are left out.
- If a zip file has both a variable font and separate files for each face, such as a download from Google Fonts, Orbis Reader imports the separate files only.

Orbis Reader copies each font to its own folder in the fonts folder, named for the font, with its license file if there is one. The font's name and faces come from the font files, not from their file names. You can also copy font files into the fonts folder yourself.

#### Downloading a font

| Font | What it is for |
|---|---|
| **OpenDyslexic** | Made for readers with dyslexia |
| **Atkinson Hyperlegible** | Made for readers with low vision, by the Braille Institute |
| **Lexend** | Made to make reading easier. Lexend has no italic |
| **Literata** | Made for reading on screens. It covers Greek, Cyrillic and Vietnamese |
| **Source Serif 4** | A clear, traditional book font |
| **EB Garamond** | A classic book font |
| **DejaVu** | The expanded character set for PDFs. It has characters that other fonts lack, such as arrows, mathematical symbols, Greek and Cyrillic. See [Save as PDF](save-as-pdf.md#the-expanded-character-set) |

Orbis Reader downloads each font from its releases on GitHub, as one zip file with the font's files and its license. It compares the zip with a checksum that is fixed in the plugin, and does not save a font that is different. The font goes into its own folder in the fonts folder, and then shows under **Vault fonts**, where its row keeps the description it had under **Downloadable fonts**.

Every font in this list is free to use, including in a PDF or EPUB that you share. Each font's license file is in its folder.

DejaVu is three fonts: DejaVu Serif, DejaVu Sans and DejaVu Sans Mono. Under **Vault fonts**, their rows show that they are for PDF exports. You can also read in them. If you delete any of the three, PDF exports use the built-in fonts, which have fewer characters, until you download DejaVu again. The delete confirmation includes this warning.

#### Fonts on other devices

The fonts folder is part of your vault, so your sync tool copies the fonts to your other devices. The **Vault folder for fonts** setting and which fonts are shown are shared too. See [Sync and Devices](sync-and-devices.md#settings-shared-between-devices).

Until a font's files reach a device, the **Font** list on that device shows the font as *not on this device*, and books use the default font. A system font that a device does not have is shown the same way. A missing system font is drawn in a similar font that the device has. Georgia, Palatino and Times New Roman are drawn in the device's serif font, and Arial, Trebuchet MS and Verdana in its sans-serif font.

Android uses its own fonts for some system font names. There, Georgia, Palatino and Times New Roman are drawn in the same serif font, and Arial and Verdana in the same sans-serif font. On Android, the **Fonts** page shows *Same as the device's serif font* or *Same as the device's sans-serif font* for these, and the **Font** list adds *(device serif)* or *(device sans-serif)*. Trebuchet MS is not on Android.

If you move or rename the fonts folder in Obsidian's file explorer, **Vault folder for fonts** changes to match.

---

## Reading behavior

These settings are in **Settings → Orbis Reader → Reading behavior**. They change how the reader behaves while you read. For settings about what you add to a book, see [Annotations](#annotations).

| Setting | What it does |
|---|---|
| **Turn pages with the keyboard** | Moves through the book with the Left and Right arrow keys, Space, Page Up and Page Down. Other hotkeys that you set keep working. Enabled by default |
| **Show page arrows** | Shows the ‹ and › at the edges of the page. When they are hidden, selecting either edge still turns the page. Enabled by default |
| **Link preview** | Shows a preview of the destination when you select a link in a book. Enabled by default |
| **Flash book text for navigation and search results** | Flashes the passage when a search result, a bookmark or a link takes you to it. Enabled by default |
| **Show note icons** | Shows an icon beside each annotation note, in the margin beside the book. The **Toggle note icons** button and command change the same setting. Enabled by default, and set on each device |
| **Show recall entries** | Shows a dotted underline under the words and phrases in the book's recall list, and a bar beside its passages. Select one to open its entry. The checkbox on the Navigator's **Recall list** tab changes the same setting. Off at first, and set on each device. Shown only while the recall list is turned on |
| **Confirm before deleting notes** | Prompts you before an annotation note is deleted. Enabled by default |

### Opening a book

These settings set how a book opens. They apply each time a book opens:

- When you select the book in the Files pane
- When you select a link to the book
- When you open the book from the library
- When Obsidian opens the books that you had open

| Setting | What it does |
|---|---|
| **How the book opens** | Sets the view that a book opens in: **Standard mode**, **Focus mode** or **Full-screen audio player**. The default is **Standard mode** |
| **Open with** | Sets the bar that opens under the toolbar: **Listening bar**, **Auto-scroll bar**, **Search bar** or **No bar**. The auto-scroll bar opens only in Scrolled mode. The default is **No bar**. Hidden when **How the book opens** is **Full-screen audio player** |

The button with the headphones icon in the library and a `listen=1` link always start listening. These settings do not change them.

### Read in Orbis Reader

These settings are on the **Read in Orbis Reader** page, under **Opening a book**. They set how a note opens when you use [Read in Orbis Reader](read-in-orbis-reader.md), and the type of its title note.

| Setting | What it does |
|---|---|
| **Change how the book opens when using Read in Orbis Reader** | Shows **How the book opens** and **Open with**. When it is disabled, the book opens the same way as other books. Disabled by default |
| **How the book opens** | Sets the view: **Standard mode**, **Focus mode** or **Full-screen audio player**. The default is **Standard mode**. Shown only when **Change how the book opens when using Read in Orbis Reader** is enabled |
| **Open with** | Sets the bar that opens under the toolbar: **Listening bar**, **Auto-scroll bar**, **Search bar** or **No bar**. The auto-scroll bar opens only in Scrolled mode. The default is **Listening bar**. Hidden when **How the book opens** is **Full-screen audio player** |
| **Type** | Sets the `type` property of the book's title note. The default is `obsidian-note`. Shown only when Library dashboards is enabled |

The **Read in Orbis Reader** row on the **Reading behavior** page shows the selected view and bar. It shows them only when **Change how the book opens when using Read in Orbis Reader** is enabled.

### Page numbers

Some books have the page numbers of their printed edition. Choose how Orbis Reader shows them. Books without page numbers show locations. These settings are available whether or not the progress indicator is shown.

| Setting | What it does |
|---|---|
| **Page numbers or locations** | What the progress indicator, the contents and the Go to bar show: **Page numbers** (the default), **Locations** or **Both**. See [Page numbers](reading-progress.md#page-numbers) |
| **Show page breaks in the text** | Shows a small, muted page number, such as `\| p. 13 ›`, where each page of the printed edition begins. Off by default. Not shown with **Locations**. See [Show page breaks in the text](reading-progress.md#show-page-breaks-in-the-text) |

### Reading ruler

In Scrolled mode, the reading ruler keeps a few lines clear and dims the rest of the page. To turn it on, select **Reading ruler** on the toolbar or in the book's **More options** menu. These settings are set on each device. See [Reading ruler](reading-a-book.md#reading-ruler).

| Setting | What it does |
|---|---|
| **Height** | Sets how many lines are clear: **1 line**, **3 lines** (the default), **5 lines**, **7 lines** or **9 lines**. On a small page, the ruler can have fewer |
| **Dimming** | Sets how much the rest of the page is dimmed: **Light**, **Medium** (the default) or **Strong** |
| **Handle** | Sets the side of the page that has the ruler's handle: **Left** or **Right** (the default). Drag the handle to move the ruler up or down the page. **Off** hides the handle, and the ruler stays where you put it |

### Reading progress indicator

The progress indicator is on the toolbar, and at the bottom of the page in Focus mode. Select it to go to the next mode that is enabled. After the last mode, the progress indicator is blank.

| Setting | What it does |
|---|---|
| **On the toolbar** | Where the progress indicator is on the toolbar: **Left**, **Center** (the default) or **Right**. **Off** hides it |
| **In Focus mode** | Where the progress indicator is at the bottom of the page in Focus mode: **Left**, **Center** (the default) or **Right**. **Off** hides it |
| **📖 Book % complete** | Shows how much of the book you have read, based on your current location |
| **📑 Chapter % complete** | Shows how much of the chapter you have read, based on your current location |
| **📖 Book position** | Shows your page number and the highest page number in the book. In a book without page numbers, shows your location and the total number of locations |
| **📑 Chapter position** | Shows your page number in the chapter and the chapter's pages, or your location in the chapter and the chapter's locations |
| **📖 Book time remaining** | Shows the estimated time to finish the book, based on your reading speed |
| **📑 Chapter time remaining** | Shows the estimated time to finish the chapter, based on your reading speed |
| **⏱ Today** | Shows your minutes today, against the daily goal if one is set. With no daily goal, it shows your time this week against the weekly goal, or this month against the monthly goal. Shown only while Reading streaks and goals is turned on. See [Reading Streaks and Goals](reading-streaks-and-goals.md#today-in-the-progress-indicator) |

The modes apply to both places. When both are **Off**, the modes are hidden. The first six modes are enabled by default, and at least one of them must stay enabled. **⏱ Today** shows while Reading streaks and goals is on.

---

## Listening

These settings are in **Settings → Orbis Reader → Listening**. They change the voices, playback, the full-screen audio player and the pronunciation glossary. See [Listening](listening.md).

| Setting | What it does |
|---|---|
| **Live voice** | Opens a page where you select the voice that reads aloud without a recording. The row shows the selected voice |
| **Hear the live voice** | Plays a sample of the live voice |
| **Recorded voice** | Opens a page with the settings for recordings. Recordings are higher quality and use less battery. The row shows the voice for the next recording |
| **Hear the recording voice** | Plays a sample of the voice for recordings |
| **Downloaded voices** | Opens the **Downloaded voices** dialog, where you delete Orbis voices to free space on this device. The button is **Manage downloads** |

### Playback

| Setting | What it does |
|---|---|
| **Rewind button** | Sets how far back the rewind button goes, from 5 to 60 seconds. It goes back to the start of a sentence. The default is 15 seconds |
| **Forward button** | Sets how far forward the forward button goes, from 5 to 60 seconds. The default is 15 seconds |
| **Read ahead** | Sets how much text a live voice prepares at a time: **Sentence** or **A few sentences**. **A few sentences** starts a little more slowly and can play more smoothly on a slower device. The default is **Sentence** |
| **Highlight while reading** | Sets how much text is highlighted as it is read: **Off**, **Word**, **Sentence** or **Paragraph**. The default is **Sentence** |
| **Always use the live voice** | Uses your live voice even when a book has a recording. Disabled by default |
| **Keep screen awake while listening** | Keeps the screen on while audio plays. This uses more battery. Disabled by default |
| **Sleep timer durations** | Sets the sleep timer's three preset durations, from 1 to 180 minutes. The defaults are 15, 30 and 60. They are shared with your other devices. See [Set a sleep timer](listening.md#set-a-sleep-timer) |

### Full-screen audio player

| Setting | What it does |
|---|---|
| **How much the mark button marks** | Sets whether the mark button in the full-screen audio player marks the **Sentence** or the **Paragraph**. The default is **Sentence** |
| **How much the note button captures** | Sets whether the note button in the full-screen audio player captures the **Sentence** or the **Paragraph**. The default is **Sentence** |

### Pronunciation glossary

This section has one row. The row shows how many respellings you have, and its **Manage glossary** button opens the pronunciation glossary.

Add a respelling to set how a voice pronounces a word, for example a name. The voice uses the respelling in every book. You can also add respellings from the Look-up dialog while you read. See [Look-up](look-up.md).

---

## Annotations

These settings are in **Settings → Orbis Reader → Annotations**. They change the marks, reading records, notes styles and Save annotations as PDF. An annotation is a bookmark, a passage selection or an annotation note.

| Setting | What it does |
|---|---|
| **Manage annotation presets** | Opens the **Marks manager**, where you define marks and select the preset that a book uses. See [Annotations and Presets](annotations-and-presets.md) |
| **Reading records** | Opens the [Reading records](#reading-records) page |
| **Notes styles** | Opens the [Notes styles](#notes-styles) page |
| **Save annotations as PDF** | Opens the [Save annotations as PDF](#save-annotations-as-pdf) page |

### Reading records

These settings are in **Settings → Orbis Reader → Annotations → Reading records**. See [Reading Records](reading-records.md).

| Setting | What it does |
|---|---|
| **Write a reading record for each book as you read** | Sets when reading records are written: **Off**, **On for every book** or **Ask for each book**. The first time you enable reading records, a dialog prompts you for their folder. The default is **Off** |
| **Where each book's reading record goes** | Sets where reading records are saved: **In one folder for every book** or **Beside each book** |
| **Folder for reading records** | Sets the folder for the reading records of every book. Shown only when **In one folder for every book** is selected |
| **Create one base covering every book** | Adds one Obsidian base that shows the reading records from every book. Each book also has its own base |
| **Folder for the base covering every book** | Sets the folder for that base. Shown only when **Create one base covering every book** is enabled |
| **Passage selections**, **Notes** and **Bookmarks** | Sets which annotations get a reading record. These are under **What gets added to the vault**. **Passage selections** and **Notes** are enabled by default. At least one must stay enabled |

The settings below **Write a reading record for each book as you read** show after you set up reading records.

### Notes styles

**Generate notes** uses a notes style to write the annotations in a book to Obsidian notes: one note, or a book folder with one note for each chapter. These settings are in **Settings → Orbis Reader → Annotations → Notes styles**. The page lists the notes styles that you can select in [Generate Notes](generate-notes.md).

A notes style sets what a notes file contains, how it is laid out, and which marks it includes. Each notes style has settings such as **Default folder for notes files**, **Save as** and **Note content**. **Set as default** selects the notes style that the Generate notes dialog shows first.

A notes style can write a book folder that contains no annotations. Use it to make an outline of a book that you have not marked.

### Save annotations as PDF

These settings are in **Settings → Orbis Reader → Annotations → Save annotations as PDF**. See [Save Annotations as PDF](save-annotations-as-pdf.md).

| Setting | What it does |
|---|---|
| **Default folder for PDF files** | Sets where PDFs are saved: **Same folder as the book** or **In the folder specified below**. The default is **Same folder as the book**. This setting is separate from the one in **Conversions → Save as PDF** |
| **PDF folder path** | Sets the folder for PDFs. Shown only when **In the folder specified below** is selected |
| **Marked up by** | Sets the name printed under the title of the PDF. **Conversions → Save as PDF** uses the same name. A change in one place also changes the other |
| **Font** | Sets the font for the passages that you marked. Lists **Default** and the fonts in your vault that a PDF can use. **Conversions → Save as PDF** uses the same font. See [Save as PDF](save-as-pdf.md#the-font) |

---

## Look-up

These settings are in **Settings → Orbis Reader → Look-up**. They change the offline dictionaries, the sections of the Look-up dialog, and the search destinations. See [Look-up](look-up.md).

| Setting | What it does |
|---|---|
| **Webster’s 1913** | Downloads or removes Webster's 1913, a historical English dictionary. About 21 MB |
| **WordNet 2025** | Downloads or removes Open English WordNet, a modern English dictionary. About 21 MB |
| **Look-up sections** | Lists the sections of the Look-up dialog: **Definition**, **In your vault** and **Search the web**. You can reorder them and hide them. At least one must stay visible |
| **Search destinations** | Lists the websites in the **Search the web** section. You can add, edit, reorder and disable them. At least one must stay active |

The dictionaries are under **Offline dictionaries**. Each has a **Download** button, which changes to **Remove** after the download.

Look-up shows definitions from each dictionary that is downloaded. To stop showing the definitions from a dictionary, select **Remove**.

---

## Recall list

These settings are in **Settings → Orbis Reader → Recall list**. The first, **Enable the recall list**, turns the whole recall list on or off. It is off at first, and the other settings show only while it is on. See [Turn on the recall list](recall-list.md#turn-on-the-recall-list).

The other settings change which cards a review of a book's recall list shows, which sentences **Fill in the blank** uses and where **Export recall list** puts its note. They apply to every book, and are shared with your other devices. To add entries and review them, see [Recall List](recall-list.md).

### Card types

The cards a review uses, for a word or phrase and for a passage. At least one of each must stay on. To use fewer cards for one entry, open the entry, select **Edit**, and clear the cards that you do not want under **Cards**.

| Setting | What it does |
|---|---|
| **Definition** | Shows the word or phrase. You recall what it means |
| **Fill in the blank** | Shows a sentence from the book, with a gap in place of the word or phrase |
| **Word from definition** | Shows the definitions. You recall the word or phrase |
| **Multiple choice** | Shows the word or phrase with four meanings, three of them from other entries in the book. You select the right one, or press 1 to 4. It is used when the book has at least three other entries with a definition |
| **Passage recall** | Shows your question about a passage. You recall the passage |
| **Hidden words** | Shows a passage with the words that you selected to hide. You recall them. To select the words, open the entry, select **Edit**, and select each word under **Words to hide** |

### Fill in the blank

| Setting | What it does |
|---|---|
| **Sentences for Fill in the blank** | Chooses which sentences a **Fill in the blank** card uses. **Only sentences you chose** uses the sentence that you saved the entry from and the ones that you added. **Any sentence up to the furthest you chose** also uses other sentences with the word, up to the furthest of those. This is the default. Shown when **Fill in the blank** is on. To change this for one entry, select an option under **Sentences for Fill in the blank** in its editor |

To add a sentence, select the word somewhere else in the book and select **Recall entry** in the Look-up dialog. Then select **Add** under **This sentence**. See [Which sentences Fill in the blank uses](recall-list.md#which-sentences-fill-in-the-blank-uses).

### Export recall list

**Export recall list** writes the book's entries as a note of flashcards for the Spaced Repetition plugin. See [Export to Spaced Repetition](recall-list.md#export-to-spaced-repetition).

| Setting | What it does |
|---|---|
| **Default folder for recall list notes** | **Same folder as the book** puts the note beside the book. This is the default. **In the folder specified below** puts it in **Recall list folder path**. To change it for one export, select **Save to** in the dialog |
| **Deck tag** | The tag that the Spaced Repetition plugin uses for flashcards, `#flashcards` unless you changed it in that plugin. Each book is a deck under it, such as `#flashcards/book-title` |

---

## Reading streaks and goals

These settings are in **Settings → Orbis Reader → Reading streaks and goals**. The first, **Enable reading streaks and goals**, turns tracking, streaks and goals on or off. It is off at first, and the other settings show only while it is on. See [Turn on reading streaks and goals](reading-streaks-and-goals.md#turn-on-reading-streaks-and-goals).

Every setting but **Pause when idle** is shared with your other devices. A change to a goal or to one of its rules applies from today, so past days keep how they counted. See [A change applies from today](reading-streaks-and-goals.md#a-change-applies-from-today).

| Setting | What it does |
|---|---|
| **Enable reading streaks and goals** | Track your reading and set goals. Turning it off keeps your history |
| **Daily streak rest days** | Under **Streaks**. Shows the days that you chose. **Choose** opens a dialog with a checkbox for each day of the week. A rest day that you don't read is passed over, so it doesn't break the daily streak or a daily goal's streak. None by default. See [Rest days](reading-streaks-and-goals.md#rest-days) |
| **Weekly streak minimum active days** | Under **Streaks**. The days you need to read in a week to keep the weekly streak, from **1 day a week** to **7 days a week**, or **No weekly streak**. Marked rest days can keep the streak but never add to it. 5 by default. See [The weekly streak](reading-streaks-and-goals.md#the-weekly-streak) |
| **Mark rest days** | Under **Streaks**. **Choose** opens the **Mark rest days** dialog, to mark or unmark days in the past or up to a year ahead. See [Mark rest days](reading-streaks-and-goals.md#mark-rest-days) |
| **Daily** | Under **Reading goals**. A goal for reading time each day, from 5 to 120 minutes, or **No goal**, the default. See [Reading goals](reading-streaks-and-goals.md#reading-goals) |
| **Weekly** | Under **Reading goals**. A goal for reading time each week, from 30 minutes to 14 hours. **No goal** by default |
| **Monthly** | Under **Reading goals**. A goal for reading time each calendar month, from 2 to 50 hours. **No goal** by default |
| **Finished chapters** | Under **Reading goals**. A number of chapters, from 1 to 10 a day, 1 to 30 a week or 5 to 100 a month, across every book. **No goal** by default. See [Chapters read](reading-streaks-and-goals.md#chapters-read) |
| **Minimum chapter length** | Under **Reading goals**. Only sections with at least this many words count as chapters, in every book. Select **Any length**, or from 100 to 3,000 words. **100 words** by default. See [Choose which sections count as chapters](reading-streaks-and-goals.md#choose-which-sections-count-as-chapters) |
| **Finished books** | Under **Reading goals**. A number of books that you mark as finished, from 1 to 5 a week, 1 to 12 a month or 5 to 100 a year. A book finished twice counts twice. **No goal** by default. See [Finished books](reading-streaks-and-goals.md#finished-books) |
| **Notices for goals and milestones** | Under **Reading goals**. Shows a notice once in each period for each goal, on the device that met it. It also shows one for each milestone, a finish-by date reached and a reading list met. The ✓ in the progress indicator stays when it is off. On by default. See [Milestones](reading-streaks-and-goals.md#milestones) |
| **Count listening time** | Under **Tracking options**. Counts listening toward the streaks, the reading time goals and the **Today** mode. Chapters, books and the view's statistics count listening either way. Off by default. See [Listening](reading-streaks-and-goals.md#listening) |
| **First day of the week** | Under **Tracking options**. Where a week starts, for the weekly streak and the weekly goals. **Language default**, the default, shows the first day for Obsidian's language, such as **Language default (Sunday)**. You can select **Sunday**, **Monday** or **Saturday** instead. Changing it regroups your past weeks |
| **Add reading time to the daily note** | Under **Tracking options**. Writes each book's reading to that day's daily note, under **Reading**, once the note exists. Needs the **Daily notes** core plugin. Off by default. See [In your daily note](reading-streaks-and-goals.md#in-your-daily-note) |
| **Pause when idle** | Under **Tracking options**. How long time counts after your last input, from 30 seconds to 3 minutes. 2 minutes by default. Set on each device. See [Pause when idle](reading-streaks-and-goals.md#pause-when-idle) |

A book's finish-by date is set from the book, not here. See [Finish a book by a date](reading-streaks-and-goals.md#finish-a-book-by-a-date).

---

## Library dashboards

These settings are in **Settings → Orbis Reader → Library dashboards**. They change the title notes, covers, dashboards, collections and properties of the library. See [Library Dashboards](library-dashboards.md).

| Setting | What it does |
|---|---|
| **Enable the library** | Shows your titles on dashboards, which you open from the ribbon. When you enable it, a dialog prompts you for the folder for title notes and whether to save covers. Disabled by default |
| **Folder for new title notes** | Sets where new title notes are written |
| **Save cover images** | Saves a cover image file for each book, about 40 KB each. Disabled by default |
| **Covers folder** | Sets where cover images are saved. The default is a `covers` folder in the folder for title notes |
| **Library status** | Shows which books are cataloged and which are not. **Review** opens the catalog review |
| **Show a notice when books are uncataloged** | Shows a notice at the top of the dashboard, with a shortcut to the catalog review. Enabled by default |
| **Dashboards and collections** | Opens a page where you build dashboards, add widgets and define collections |
| **Properties** | Opens a page where you match library properties to the properties in your notes, add custom properties and name their values |

When **Enable the library** is disabled, the other settings on this page are hidden. The ribbon button and the command are also hidden, and an open Library view closes.

---

## Book sources

These settings are in **Settings → Orbis Reader → Book sources**. They change the OPDS feeds and the folder for downloaded books. See [Book Sources](book-sources.md).

| Setting | What it does |
|---|---|
| **Book sources** | Enables book sources. When you enable it, a dialog prompts you for your consent and for the folder for downloads. Disabled by default |
| **Downloads folder** | Sets where downloaded books are saved |
| **OPDS feeds** | Lists your OPDS feeds. To add a feed, select **Add a source**. You can edit, reorder, enable, disable and delete feeds. Project Gutenberg is in the list by default |

When **Book sources** is disabled, the other settings on this page are hidden. The ribbon button and the command are also hidden.

---

## Conversions

These settings are in **Settings → Orbis Reader → Conversions**. The page has one page for each conversion. Each page sets the defaults that its dialog starts with. To find which conversion to use, see [Exporting and Converting with Orbis Reader](exporting-and-converting.md).

For settings about your annotations, see [Annotations](#annotations).

### Save as Markdown

These settings are in **Settings → Orbis Reader → Conversions → Save as Markdown**. See [Save as Markdown](save-as-markdown.md).

| Setting | What it does |
|---|---|
| **Default folder for Markdown files** | Sets where converted books are saved: **Same folder as the book** or **In the folder specified below**. The default is **Same folder as the book** |
| **Markdown folder path** | Sets the folder for converted books. Shown only when **In the folder specified below** is selected |
| **Default format** | Sets **Book folder**, with one note for each chapter, or **Single Obsidian note**, with the whole book in one note. The default is **Book folder** |
| **Include images** | Saves the book's images in the vault. Enabled by default |
| **Link format** | Sets wikilinks or standard Markdown links for images and for the book's own links. The default is wikilinks. You can set it only here, because the Save as Markdown dialog does not show it |

### Save as PDF

These settings are in **Settings → Orbis Reader → Conversions → Save as PDF**. See [Save as PDF](save-as-pdf.md).

| Setting | What it does |
|---|---|
| **Default folder for PDF files** | Sets where PDFs are saved: **Same folder as the book** or **In the folder specified below**. The default is **Same folder as the book**. This setting is separate from the one in **Annotations → Save annotations as PDF** |
| **PDF folder path** | Sets the folder for PDFs. Shown only when **In the folder specified below** is selected |
| **Marked up by** | Sets the name printed on the cover sheet. **Annotations → Save annotations as PDF** uses the same name. A change in one place also changes the other |
| **Font** | Sets the font for the book's text. Lists **Default** and the fonts in your vault that a PDF can use. **Annotations → Save annotations as PDF** uses the same font. See [Save as PDF](save-as-pdf.md#the-font) |
| **Include marks and notes** | Draws your marks in the book's text. When it is disabled, the PDF is a plain copy of the book. Enabled by default |
| **Cover sheet** | Adds a first page with the title and a legend that shows what each mark means. Hidden when **Include marks and notes** is disabled. Enabled by default |

The expanded character set for PDFs is downloaded on the [Fonts](#fonts) page. See [Save as PDF](save-as-pdf.md#the-expanded-character-set).

### Save as EPUB

These settings are in **Settings → Orbis Reader → Conversions → Save as EPUB**. See [Notes to EPUB](notes-to-epub.md).

| Setting | What it does |
|---|---|
| **Default folder for EPUB files** | Sets where EPUB files are saved: **Beside the note or folder** or **In the folder specified below**. The EPUB for a folder is saved beside the folder, not in it. The default is **Beside the note or folder** |
| **EPUB folder path** | Sets the folder for EPUB files. Shown only when **In the folder specified below** is selected |
| **Fetch remote images by default** | Downloads the images that notes link to on the web, and adds them to the EPUB. Disabled by default, because it contacts servers outside your vault |
| **Type for converted books** | Sets the `type` property of a converted book's title note. The default is `book`. Shown only when Library dashboards is enabled |
| **Chapter breaks** | Sets the heading level that starts a new chapter: **None — one chapter**, or **Heading 1** to **Heading 6**. The default is **Heading 2**. If the content has no heading at that level, Orbis Reader uses the nearest level |
| **Font** | Sets the font that a converted book carries and is set in. Lists **None (the reading app chooses)** and the fonts in your vault that a book can carry. See [Notes to EPUB](notes-to-epub.md#the-books-font) |

---

## Devices

These settings are in **Settings → Orbis Reader → Devices**. They change how you use this vault on more than one device. See [Sync and Devices](sync-and-devices.md).

| Setting | What it does |
|---|---|
| **Use this vault on more than one device** | Enables multi-device use on this device. The first time, it opens the setup dialog. When it is disabled, the other settings on this page are hidden and have no effect. Disabled by default |
| **Device name** | Sets the name that Orbis Reader shows for this device. If it is blank, a book's reading data shows **This device** here and the device ID on your other devices |
| **Device ID** | Shows the identifier of this device in the files that Orbis Reader writes. You can select and copy it, but you cannot change it |
| **Share reading location with other devices** | Reads the reading locations from your other devices, and shows them in the **Device locations** dialog when you open a book. Enabled by default |
| **Share Orbis Reader configuration in the vault** | Writes this device's configuration to files in the vault, and reads the files from your other devices. Disabled by default |
| **Vault folder for configuration files** | Sets the folder for configuration files. The default is `!orbis-data/sync`. Shown only when **Share Orbis Reader configuration in the vault** is enabled |
| **Remind me to update this device** | Shows a daily notice when another device has a newer version of Orbis Reader. Shown only when **Share Orbis Reader configuration in the vault** is enabled. Enabled by default |
| **Remind me to update other devices** | Shows a daily notice when another device has an older version of Orbis Reader, or a different build of the same version. Shown only when **Share Orbis Reader configuration in the vault** is enabled. Enabled by default |
| **All devices** | Lists the devices that have written to the vault, with each one's version, build and the date that it was last active. **Mute alerts** stops the alerts to update a device. See [The devices in your vault](sync-and-devices.md#the-devices-in-your-vault) |

Orbis Reader writes files to your vault. To copy them to your other devices, use a sync tool, such as Obsidian Sync, iCloud or Syncthing.

---

## See also

- [Display Settings](display-settings.md): describes display styles and the display style bar
- [Sync and Devices](sync-and-devices.md#settings-shared-between-devices): describes which settings are shared with your other devices
- [Command Reference](command-reference.md): lists the commands in the command palette
- [Getting Started](getting-started.md): describes how to install Orbis Reader and open a book
