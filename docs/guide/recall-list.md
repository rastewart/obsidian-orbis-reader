# Recall List

← [User Guide](README.md)

---

## Overview

The recall list contains the words, phrases and passages that you want to remember from a book and the questions that you write about it. You review them by reviewing cards. After reviewing each card, you select how well you knew the entry. Entries that you know well are shown less often, and entries that you forget are shown sooner. This method is called spaced repetition. The time between reviews of an entry grows from 1 day to 64 days as you get to know it. See [When an entry comes back](#when-an-entry-comes-back).

Each book has its own recall list. It is stored beside the book in your vault and shared with your other devices. See [On more than one device](#on-more-than-one-device).

---

## Turn on the recall list

The recall list is off until you turn it on. To turn it on, do one of these:

- In **Settings → Orbis Reader → Setup**, select **Enable** on **Recall list**.
- In **Settings → Orbis Reader → Recall list**, turn on **Enable the recall list**.

The setting is shared with your other devices.

While it is off, Orbis Reader shows nothing of the recall list:

- The Navigator has no **Recall list** tab.
- Marks, notes, the marks bar and the Look-up dialog have no **Recall** button.
- The recall commands and **Export recall list…** in the **⋯** menu are not offered.
- The reading data has no **Recall list** section, and the book's text shows no entries.
- Settings shows only the switch on the **Recall list** page, and no **Show recall entries** on **Reading behavior**.

Turning it off does not delete your entries. When you turn it on again, they are all there.

---

## The Recall list tab

The Recall list tab is in the **Navigator**, after the **Annotations** tab. To open it, select the **Navigator** button (☰) and then the Recall list tab, or run **Open Recall list tab** from the command palette.

The top of the tab has these items.

| Item | What it does |
|---|---|
| **Show recall entries in the book** | Shows where your entries are in the book's text. See [Show entries in the book](#show-entries-in-the-book) |
| **Review** | Starts a review. How many entries are due is shown beside it. See [Review](#review) |
| **New entry** | Opens the editor for an entry of your own. See [Add an entry of your own](#add-an-entry-of-your-own) |

Below them, the entries are in three sections, **Words and phrases**, **Passages** and **Questions and answers**. **Questions and answers** shows once you have written one. In each section, the entries are in the order that they appear in the book, under a header for each chapter.

Each row shows the entry and one line under it. For a word or phrase, the line is its first definition. For a passage, it is your question or how many of its words are hidden. The row also shows how many times the entry appears in the book. It also shows when the entry is next due, as **New**, **Due now**, **Due tomorrow** or **Due in 4 days**.

When an entry cannot be reviewed yet, the line under it shows what it needs, such as *Add a definition to review this*. The line is in the accent color. Select the line to open the editor.

- Select a row to go to the place in the book where the entry was saved.
- Select the **Open entry** button (the info icon) on a row to open the entry. See [Open, edit or delete an entry](#open-edit-or-delete-an-entry).
- Select **Delete** on a row to delete the entry.

On a computer, **Open entry** and **Delete** show when you hover over the row. On a touch screen, they are always shown.

---

## Add an entry

### From Look-up

1. Select a word, phrase or passage in the book.
2. Select **Look up**. The Look-up dialog opens.
3. Select **Add recall entry**.

The entry is saved at once, with the sentence it is in, where it is in the book and the definitions that the dictionaries give. The button changes to **Recall entry**. Select it to open the entry.

If no dictionary has the word, the entry editor opens so that you can write a definition. A passage always opens the editor, so that you can write a question about it.

To add the selected text without opening the Look-up dialog, run **Add or edit recall entry for selection** from the command palette. If the selection is already in the recall list, its entry opens.

### From a mark or note

Select a passage selection or a note's icon, then select **Recall**. See [Add a mark or note to the recall list](marks-and-notes.md#add-a-mark-or-note-to-the-recall-list).

### Add an entry of your own

An entry of your own is something the book made you think of, rather than words that you selected in it. It might be a question about the plot or a word that you want to learn.

1. In the Recall list tab, select **New entry**, or run **New recall entry** from the command palette.
2. Select the kind of entry:
   - **Word or phrase**. Type it, then select **Look up** to get its definitions from the dictionaries. You can add your own definition or use only your own.
   - **Question and answer**. Type the question, which is the front of the card, and the answer, which is the back.
3. Select **Save**.

The entry is listed at your current page. If the word or phrase is already in the recall list, its entry opens instead.

---

## Open, edit or delete an entry

### The entry view

To open an entry, select **Open entry** on its row in the Recall list tab. You can also select **Recall entry** in the Look-up dialog, or select the entry in the book when entries are shown in it. The entry view shows what its cards will show. A long list of definitions scrolls on its own, so **Saved from** stays in sight below it.

| Item | What it does |
|---|---|
| **Saved from** and **Go to** | Shows where the entry was saved. **Go to** goes there |
| The count and **Find all** | Shows how many times the entry appears in the book. **Find all** shows each place |
| **This sentence** and **Add** | The sentence that you opened the word from. **Add** adds it for **Fill in the blank** to use, and **Added** shows in its place. Shown when you open a word from somewhere else in the book, earlier or later |
| **Edit** | Opens the entry editor |
| **Delete** | Deletes the entry |

To close the entry view, select outside it.

### The entry editor

To open the editor, select **Edit** in the entry view. The fields depend on the kind of entry.

| Field | What it contains |
|---|---|
| **Definition** | For a word or phrase, the definitions from each dictionary, each with a checkbox. Only the checked ones are kept and shown on the cards |
| **Your definition** | Your own definition of a word or phrase |
| **Question** | For a passage, the question that you answer from memory. A passage needs a question or hidden words to be reviewed |
| **Passage** | The passage. You can shorten it to the part worth remembering |
| **Words to hide** | For a passage, the words that a **Hidden words** card hides. Select a word to hide it, and select it again to show it |
| **Extra context** | Text shown under a passage on the back of its card, for example who is speaking |
| **Cards** | The kinds of card that this entry uses. The last one left stays on. **Multiple choice** is unavailable until three other words in the book have a definition, and the line under it shows how many more are needed |
| **Other sentences for Fill in the blank** | Under **Saved from**, the sentences that you added under **This sentence** in the entry view, in book order under their chapters. Select **Remove this sentence** to remove one. **Sentences for Fill in the blank** is under them. See [Which sentences Fill in the blank uses](#which-sentences-fill-in-the-blank-uses) |

If the entry comes from one of your annotation notes, the note is shown under **From your note**, above the fields. You can copy from it. It is not saved with the entry.

Select **Save** to keep your changes or **Cancel** to leave without them. Selecting outside the editor does not close it, so that you do not lose what you typed.

### Delete an entry

1. Select **Delete** on the entry's row in the Recall list tab, in the entry view or in the editor.
2. In the **Delete recall entry** dialog, select **Delete**.

The entry's review history is deleted with it.

---

## Show entries in the book

Check **Show recall entries in the book** at the top of the Recall list tab. You can also run **Toggle recall entries in the book** or use **Settings → Orbis Reader → Reading behavior → Show recall entries**. All three change the same setting.

- Words and phrases have a dotted underline in the accent color, at every place they appear in the book.
- Passages have a thin bar in the left margin.
- Select a dotted word or a passage's text to open its entry.

Selecting a mark or a note still opens the mark or note. Use its **Recall** button to reach the entry.

This setting applies to every book, on the device where you set it.

---

## Review

### Start a review

1. Select **Review** in the Recall list tab, or run **Review this book's recall list** from the command palette.
2. On the start page, select what to review:

| Choice | What it reviews |
|---|---|
| **Due today** | The entries that are due. An entry that you have not reviewed yet is due. When nothing is due, *Nothing due for review* is shown in its place |
| **All entries** | Every entry that can be reviewed, due or not |
| **Select entries** | A list of the entries, each with a checkbox. Check the ones that you want, then select **Start**. To change all of them, select **Select all**, **Clear** or **Invert** |
| A set under **Saved sets** | The entries in the set. See [Saved sets](#saved-sets) |

On a computer, press the up and down arrow keys to move between the choices. Press Enter to start the one selected.

In the **Select entries** list, a long passage is shortened. To see the whole entry, select **Open entry** (the info icon) on its row. You can edit or delete the entry from there. **Go to** and **Find all** are not shown, because they would leave the review. The entries that you checked stay checked.

#### The order of entries

A review takes the entries that you have not reviewed first, then the longest overdue, then the soonest due. Entries due on the same day are shuffled, in a new order each time.

To shuffle the whole review instead, check **Shuffle all the cards** at the bottom of the start page. The entries then come in any order, whether they are due or not. This is set for every book and is shared with your other devices.

### The cards

Each time you review an entry, it shows one card. The next review of the entry shows the next kind of card, in turn.

| Card | Front | Back |
|---|---|---|
| **Definition** | The word or phrase | Its definitions |
| **Fill in the blank** | A sentence from the book, with a gap in place of the word or phrase | The whole sentence, then the definitions |
| **Word from definition** | The definitions | The word or phrase |
| **Multiple choice** | The word or phrase, with four meanings | Whether you selected the right meaning, then the definitions |
| **Passage recall** | Your question about a passage | The passage, then your extra context |
| **Hidden words** | The passage, with the words that you selected to hide | The whole passage, with those words marked |
| **Question and answer** | Your question | Your answer |

- For a word or phrase, the cards take turns in the order **Definition**, **Fill in the blank**, **Word from definition**, then **Multiple choice**. For a passage, **Passage recall**, then **Hidden words**.
- **Fill in the blank** is used only when the book has a suitable sentence.
- **Multiple choice** takes its wrong meanings from other entries in the same book. It is used when the book has at least three other entries with a definition.

To disable a kind of card for every book, see [Settings Reference](settings-reference.md#recall-list). To stop using it for one entry, uncheck it under **Cards** in the entry editor.

#### Which sentences Fill in the blank uses

A **Fill in the blank** card takes turns through these sentences:

1. The sentence that you saved the entry from.
2. The sentences that you added with **Add** in the entry view.
3. Other sentences with the word, up to the furthest of those in the book.

For example, you save a word in chapter 1 and add a sentence from chapter 6. The card can then use any sentence with the word up to chapter 6. It does not use later sentences, so it does not show you a part of the book that you have not reached.

To use only the sentences that you chose, select **Only sentences you chose** under **Sentences for Fill in the blank** in **Settings → Orbis Reader → Recall list**. To change this for one entry, open its editor and select an option under **Sentences for Fill in the blank**. **Follow the vault setting** uses the setting.

### Answer a card

1. Read the front of the card and try to recall the back.
2. Select **Show answer**. On a **Multiple choice** card, select a meaning instead.
3. Select how well you knew it. Under each answer is when the entry will be shown again, for example *Tomorrow* or *In 4 days*.

| Answer | Use it when |
|---|---|
| **Forgot** | You did not recall it |
| **Hard** | You recalled it, but with difficulty |
| **Got it** | You recalled it |
| **Easy** | You recalled it at once |

Your answers are saved when the review ends. If you select the **Close button** or press Escape, your answers are also saved. At the end of a review, the start page shows how many entries you reviewed, so that you can start another review.

### Buttons on a card

| Button | What it does |
|---|---|
| **Next** | Moves to the next card without an answer. Shown before the card is turned |
| **Skip** | Moves to the next card without an answer. Shown after the card is turned |
| **Back** | Goes back to the card before. Any answer that you gave it is taken back, so that you can answer it again |
| **Show in context** | Shows the book's paragraph around the entry. Shown after you select **Show answer**, or a meaning on a **Multiple choice** card |
| **End review** | Goes back to the start page, keeping what you answered |

#### Keys

On a computer, each button shows its key.

| Key | What it does |
|---|---|
| Space | Shows the answer |
| 1 to 4 | Answers **Forgot**, **Hard**, **Got it** or **Easy**. On a **Multiple choice** card, selects a meaning first |
| N or S | **Next** or **Skip** |
| B | **Back** |

### When an entry comes back

Each entry has its own schedule, set by your answers to it.

| Answer | When the entry comes back |
|---|---|
| **Forgot** | Tomorrow. It is not shown again in the same review |
| **Hard** | After the same gap as last time |
| **Got it** | After a longer gap |
| **Easy** | After a much longer gap |

The gaps are 1, 2, 4, 8, 16, 32 and 64 days. **Got it** moves an entry to the next gap and **Easy** moves it two gaps. **Forgot** starts it again at 1 day. A day starts at 4 a.m., so a review just after midnight counts as the day before.

- Every answer counts, even for an entry that is not due yet.
- **Next** and **Skip** record nothing, so the entry's schedule does not change. Use them to practice without changing when entries come back.

At the top of each card, the first line shows when you last reviewed the entry. The second shows how often it is shown now.

---

## Saved sets

A saved set is a group of entries with a name, which you can review again from the start page.

### Make a saved set

1. Start a review and select **Select entries**.
2. Check the entries that you want in the set.
3. Select **Save as set**.
4. Type a name, then select **Save**.

The set is listed under **Saved sets** on the start page, with how many entries it has. The sets are in alphabetical order. Select a set to review its entries. After you save a set, it is selected on the start page. On a computer, press Enter to start it.

Each set in a book needs its own name. A set needs at least one entry.

### Edit or delete a saved set

1. Start a review. On the start page, select the edit button (pencil icon) beside the set.
2. Change the name, or check or uncheck entries.
3. Select **Save**.

To delete a set, select its delete button (trash icon) on the start page. Then select **Delete** in the **Delete set** dialog. The set's entries stay in the recall list.

When you delete an entry, it is removed from every set. A new entry is not added to any set. A set with no entries left is still listed so that you can edit or delete it, but you cannot start it.

### The entries last selected

When you select **Select entries**, the entries that you last selected in the book are already checked. To review them again, select **Start**. These entries are stored only on the device where you selected them.

---

## Export to Spaced Repetition

**Export recall list** writes the book's entries as a note of flashcards in the Spaced Repetition plugin's format. Use it if you review your cards in that plugin instead of in Orbis Reader. The plugin must be turned on in your vault to review the note.

1. Select **⋯** in the reader, then select **Export recall list…**. You can also use the command **Export recall list**.
2. To change where the note goes, select **Save to**. The note is named after the book, as *Book title recall list*.
3. To leave out some chapters, select **Chapters** and clear them. This is shown when the entries are in more than one chapter.
4. Select **Export**.

The dialog shows how many entries are exported. **4 of 6 entries** means that some are in chapters that you cleared.

The note starts with a deck tag, such as `#flashcards/book-title`, so each book is its own deck in the plugin.

### The cards in the note

Each entry has the cards that it has in a review:

| Card | In the note |
|---|---|
| **Definition** | The word or phrase on the front and its definitions on the back. A dictionary's name follows its definitions, such as **— *WordNet 2025*** |
| **Word from definition** | The definitions on the front, without the word, and the word on the back |
| **Fill in the blank** | Each sentence that you saved or added, with the word as a gap |
| **Passage recall** | Your question on the front and the passage on the back |
| **Hidden words** | The passage with the hidden words as gaps. In the plugin, each group of hidden words is its own card |
| **Question and answer** | Your question on the front and your answer on the back |
| **Multiple choice** | The word or phrase and four numbered meanings on the front, and the correct meaning on the back |

The plugin has no multiple choice. Think of the answer, then show the back. If the word is in a sentence twice, its **Fill in the blank** card shows the sentence with gaps on the front and the word on the back.

An entry with no card, such as a passage with no question and no hidden words, is not exported.

### Exporting again

The plugin saves its schedule in the note, after each card. To keep it, exporting again adds only the entries that are new since the last export, at the end of the note. Cards already in the note are not changed.

- If you edit an entry after you export it, edit its card in the note too.
- If you delete the note, the next export writes every entry again.
- Review each entry in the plugin or in Orbis Reader, not both. Each keeps its own schedule.

To set where the note goes and the deck tag, see [Settings Reference](settings-reference.md#export-recall-list).

---

## On more than one device

The recall list is stored with the book, so it is shared with your other devices when your vault syncs.

### Shared with your other devices

- The entries
- Your answers to them
- The saved sets
- **Shuffle all the cards**
- The settings on **Settings → Orbis Reader → Recall list**
- Which entries have been exported

### Stored on each device

- **Show recall entries in the book**
- The entries last selected in **Select entries**

See [Sync and Devices](sync-and-devices.md).

---

## See also

- [Look-up](look-up.md): describes the dictionaries that give an entry its definitions
- [Marks and Notes](marks-and-notes.md): describes how to add a mark or note to the recall list
- [Settings Reference](settings-reference.md#recall-list): lists the kinds of card that a review uses, and the export's settings
- [Command Reference](command-reference.md): lists the recall list commands
