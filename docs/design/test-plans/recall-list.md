# Test plan — Recall list

← [Design Docs](../README.md)

A book's recall list. It covers adding entries from Look-up, the command, a mark or a note and **New entry**, the Recall list tab, the entry view and editor, entries shown in the book, a review with its start page, cards and answers, **Select entries** and saved sets, **Export recall list**, the reading data, the **Recall list** settings page and the list on a second device. What a user sees is in the guide, [Recall List](../../guide/recall-list.md), and the design is [Recall list](../look-up-recall-list.md).

**Not here.** The Look-up dialog's dictionaries and destinations are on [Look-up](look-up.md). Marking a passage and writing a note are on [Marks and notes](marks-and-notes.md), and how a book's files reach another device is on [Sync](sync.md). Each belongs to its own page.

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

The steps build one list in order, so run the page from the top. A step tagged `each` is run on every device before the next step, and later steps on any device expect the entries it made.

---
## Setup

- [ ] `once` In **Settings → Orbis Reader → Look-up → Offline dictionaries**, download **Webster's 1913** and **WordNet 2025** if either is missing.

- [ ] `once` Open `annotation-workhorse.epub`. The Navigator has no Recall list tab, and the command palette offers no recall command, since the recall list is off. Close the book.

- [ ] `once` In **Settings → Orbis Reader → Recall list**, only **Enable the recall list** shows, off. **Reading behavior** has no **Show recall entries**. Open **Setup**. **Recall list** shows **Enable**. Select it. It reads **Ready**, and the count goes up by one.

- [ ] `once` In **Settings → Orbis Reader → Recall list**, all six card types under **Card types** are on, and **Sentences for Fill in the blank** is **Any sentence up to the furthest you chose**. In **Settings → Orbis Reader → Reading behavior**, **Show recall entries** is off.

- [ ] `once` Open `annotation-workhorse.epub`, open the **Navigator** and select the Recall list tab. If it lists entries from an earlier run, close the book, delete every file in `fixtures/!orbis-data` whose name starts with `annotation-workhorse.epub.recall` and open the book again.

---
## The empty list

- [ ] `each` The Recall list tab shows **Show recall entries in the book** with a checkbox, then **Nothing in this book’s recall list yet. Select a word, phrase or passage, open Look up and select Add recall entry.**, then **New entry**. There is no **Review** button.

- [ ] `desktop` Open the command palette and type *recall*. It offers **Add or edit recall entry for selection**, **New recall entry**, **Open Recall list tab** and **Toggle recall entries in the book**, but not **Review this book's recall list**, since nothing can be reviewed yet. Run **Add or edit recall entry for selection** with nothing selected. The Notice **Select a passage first.** shows.

---
## Adding from Look-up

- [ ] `once` In the first paragraph of the first chapter, select **lantern** in *Nobody in Marrowgate could say why the weathered lantern had been left so distant.* and select **Look up**. Beside **Pronunciation**, the dialog has **Add recall entry**. Select it. With no Notice, it changes to **Recall entry**, in the accent color.

- [ ] `each` On the Recall list tab, **Review** is at the top with **1 due for review** beside it, and **New entry** at the end of the row. **Words and phrases** lists **lantern** under the first chapter's heading. Under it is **New**, then Webster's first definition. Once the book has been searched, how many times it appears is shown beside the word.

- [ ] `once` Select **Oakhallow** anywhere in the book and look it up. Select **Add recall entry**. The dictionaries have no entry, so the entry editor opens, titled **Edit recall entry**, with **No dictionary entry** under **Definition** and **Needed to review this entry.** under **Your definition**. Select **Cancel**.

- [ ] `once` The tab lists **Oakhallow**, and its line reads **Add a definition to review this**, in the accent color. Select that line. The editor opens. Type *A village on the river* under **Your definition** and select **Save**. The row's line is now that definition.

- [ ] `once` Select the sentence *Before breakfast, Esker painted the bell tower and thought about Farrow Cross.* in the second paragraph and look it up. Select **Add recall entry**. A passage always opens the editor, which has **Passage**, **Question** and **Words to hide**, with **Needed to review this passage, unless you hide words in it.** under **Question**. Type *What did Esker paint?* and select **Save**. The tab has a **Passages** section with the passage, and the question in italics under it.

- [ ] `desktop` Select **windswept** anywhere in the book and run **Add or edit recall entry for selection**. The Notice **Added “windswept” to the recall list** shows, and the tab lists it. Select the same word again and run the command again. This time the entry view for **windswept** opens and nothing is added.

---
## The entry view

- [ ] `each` On the tab, select **Open entry** (the info icon) on the **lantern** row. The view is titled **Recall entry**. It shows the definitions, then **Saved from** with the chapter, the page and **Go to**, then **Appears N times in this book** with **Find all**, then **Edit** and **Delete**. The definitions from both dictionaries, Webster's and WordNet's, scroll together in their own box, with **Saved from** and **Go to** in sight below it.

- [ ] `each` Select outside the view. It closes. Open it again and select **Go to**. The view closes, and the book shows the sentence that **lantern** was saved from.

- [ ] `once` Open **lantern** again and select **Find all**. The view closes, and book search shows each place the word appears, starting at the first.

- [ ] `once` Select **lantern** in a different sentence, *The lantern was mentioned again, as it always was in Kettleby.*, and look it up. The button reads **Recall entry**. Select it. The view also has **This sentence** with that sentence and **Add** under it. Select **Add**. **Added** takes its place, in the accent color.

- [ ] `once` Go to the second chapter, select **lantern** in any sentence and look it up. Select **Recall entry**, then **Add** under **This sentence**.

- [ ] `desktop` **Escape** closes the entry view.

---
## The entry editor

- [ ] `once` Open **lantern** and select **Edit**. **Definition** lists each dictionary's senses with a checkbox, all checked. Uncheck every sense. With **Your definition** empty, **Check or write a definition to review this entry.** shows. Check the first sense again.

- [ ] `once` Under **Saved from**, **Other sentences for Fill in the blank** lists the Kettleby sentence under the first chapter's name, then the second chapter's name with its sentence under it, each with **Remove this sentence**. **Cards** lists **Definition**, **Fill in the blank** and **Word from definition**, all checked. **Multiple choice** is listed unchecked and dimmed, with **Needs a definition entry for 1 more word.** under it, since the book has two other words with a definition. Uncheck all but one. The last one's checkbox is disabled, and **The last card left stays on.** shows under them. Check them all again and select **Save**.

- [ ] `once` Open **lantern** and select **Edit**. Under the Kettleby sentence, **Sentences for Fill in the blank** shows **Follow the vault setting**, with **Vault setting: any sentence up to the furthest you chose.** under it. Select **Only sentences you chose** and **Save**. Open the editor again. It still shows **Only sentences you chose**. Select **Follow the vault setting** and **Save**.

- [ ] `once` Open the Esker passage and select **Edit**. Under **Words to hide**, select **Esker** and **bell**. Each is hidden. Select **bell** again. It is shown again. Select **Save**. The tab's row still shows the question.

- [ ] `once` Edit the passage again. Delete *Before breakfast,* from **Passage**. **Changing the passage cleared the hidden words.** shows. Select **Cancel**, then open the editor again. **Esker** is still hidden, since nothing was saved.

- [ ] `each` In the editor, select outside it. It stays open, so nothing typed is lost. Select **Cancel**.

---
## Entries of your own

- [ ] `once` Turn a few pages, then select **New entry** on the tab. **New recall entry** opens with **Word or phrase** selected. Type *brindle* and select **Look up**. Its definitions show, each with a checkbox. Select **Save**. The tab lists **brindle** under the chapter of the page you are on.

- [ ] `once` Open **lantern** and select **Edit**. **Multiple choice** under **Cards** is now checked and can be unchecked, and the line under it is gone, since **Oakhallow**, **windswept** and **brindle** have definitions. Select **Cancel**.

- [ ] `once` Select **New entry**, then **Question and answer**. Type *Who mended the lantern?* as the **Question** and *Tobin* as the **Answer**, and select **Save**. A **Questions and answers** section shows, with the question and its answer under it.

- [ ] `once` Select **New entry**, type *lantern* and select **Save**. The Notice **"lantern" is already in the recall list.** shows, and **lantern**'s entry view opens. Nothing is added.

- [ ] `desktop` Run **New recall entry** from the command palette. The same **New recall entry** dialog opens. Select **Cancel**.

---
## From a mark or a note

- [ ] `once` Mark the first two sentences of the first paragraph, from *Nobody in Marrowgate* to *as it always was in Kettleby.* Select the passage selection. The marks bar's **Recall** is in the accent color, since **lantern** is in it. Select **Recall**. A short list shows **lantern**, then **Add this passage**.

- [ ] `once` Select **Add this passage**. The passage is added and the editor opens for its question. Type *What was mentioned again in Kettleby?* and select **Save**. Select the passage selection and **Recall** again. The list's last item now reads **Open this passage**.

- [ ] `once` Select *Tobin Marsh counted the uneven ledger long after supper.* in the first paragraph and add a note, *Tobin keeps the books.* Open the note and select **Recall**. Nothing is inside it, so the passage is added at once and the editor opens. **From your note** shows *Tobin keeps the books.* above the fields. Type a question and select **Save**.

---
## Showing entries in the book

- [ ] `each` On the tab, check **Show recall entries in the book**. Every **lantern**, **windswept** and **Oakhallow** in the text has a dotted underline in the accent color, and each passage in the list has a thin bar in the left margin.

- [ ] `each` Select a dotted **lantern** outside the marked passage. Its entry view opens. Select the Esker passage's text. Its entry view opens.

- [ ] `once` Select the marked passage. The marks bar opens, not the entry, since a mark is opened first.

- [ ] `once` Run **Toggle recall entries in the book**. The underlines and bars go, and **Settings → Orbis Reader → Reading behavior → Show recall entries** is off. Turn the setting on. They come back, and the tab's checkbox is checked.

---
## The start page

- [ ] `each` Select **Review** on the tab. The **Review** dialog opens on its start page. **Due today** shows the same count as the tab's **N due for review**, and **All entries** shows how many can be reviewed. **Select entries** has no count. Under them, **Saved sets** says **To save a set, check its entries in Select entries and then select Save as set.**

- [ ] `desktop` **Due today** is ringed in the accent. The down arrow moves the ring to **All entries** and then **Select entries**, where it stops. The up arrow moves it back. Press **Enter** on **Due today**. The review starts.

- [ ] `desktop` Close the dialog. Run **Review this book's recall list** from the command palette. It opens the same start page.

- [ ] `each` At the left of the dialog's footer is **Shuffle all the cards**, unchecked. Start **All entries**, select **End review** and start **All entries** again. The entries never reviewed come first both times, usually in a different order. Check **Shuffle all the cards** and start **All entries**. The entries come in any order. Uncheck it.

---
## Cards and answers

- [ ] `each` Start **Due today**. The top of the first card shows **1 of N** with the kind of card under it, and **Not reviewed yet** over **Shown daily**. The card shows its front, with **Show answer** and **Next**.

- [ ] `each` Select **Show answer**. The back shows, with four answers, **Forgot** and **Hard** each over **Tomorrow**, **Got it** over **In 2 days** and **Easy** over **In 4 days**. **Next** is now **Skip**. Select **Got it**. The second card shows.

- [ ] `each` Select **Back**. The first card shows again, and its answer is taken back. Select **Show answer** and **Got it** again.

- [ ] `each` On a word's card, **Show in context** is not shown. Select **Show answer**. Select **Show in context**. A dialog titled **In context** shows the book's paragraph around the word. Close it. The card is where it was, turned.

- [ ] `desktop` On a card, press **Space**. It turns. Press **3**. It is answered **Got it**. On the next card, press **N**. It moves on without an answer. Press **B**. It goes back.

- [ ] `each` Select **End review**. The start page shows **Review finished** and **You reviewed N entries.**, counting only the cards answered. Close the dialog. On the tab, each entry answered **Got it** reads **Due in 2 days**.

- [ ] `once` Start **All entries**. A card for an entry answered today shows **Last reviewed today** over **Shown every 2 days**. Answer one card, then close the dialog with its close button. The answer is kept, and the tab's status for that entry changes.

---
## Card types

- [ ] `once` Open **Settings → Orbis Reader → Recall list**. **Card types** has a line for words and phrases, then **Definition**, **Fill in the blank**, **Word from definition** and **Multiple choice**, then a line for passages, then **Passage recall** and **Hidden words**, each on.

- [ ] `once` Under **Fill in the blank**, **Sentences for Fill in the blank** offers **Only sentences you chose** and **Any sentence up to the furthest you chose**, the second selected. Select **Only sentences you chose**. Open **Oakhallow**'s editor. It shows **Follow the vault setting**, with **Vault setting: only sentences you chose.** under it. Select **Cancel**, and set the setting back to **Any sentence up to the furthest you chose**.

- [ ] `once` Turn off **Definition**, **Fill in the blank** and **Word from definition**. **Multiple choice**'s switch is disabled, and its line reads **At least one card type stays on.** Turn off **Passage recall**. **Hidden words** is locked in the same way.

- [ ] `each` Start **All entries**. A word shows a **Multiple choice** card, with four meanings. Select a wrong one. **Not that one. The correct meaning is marked.** shows above the meanings, the right one in green and yours in red, and **Forgot** is focused. On the next word, select the right meaning. **Correct.** shows above the meanings, and **Got it** is focused.

- [ ] `once` On a computer, turn **lantern**'s card. The review grows taller than its start page to fit the long definitions, stopping a little short of the window's top and bottom. Only then do the definitions scroll.

- [ ] `each` The Esker passage shows a **Hidden words** card, with **Esker** hidden. Select **Show answer**. The whole passage shows, with **Esker** marked.

- [ ] `once` With **Fill in the blank** off, **Sentences for Fill in the blank** is not shown. Turn every card type back on. It is shown again.

---
## Select entries and saved sets

- [ ] `each` On the start page, select **Select entries**. The list's header reads **Entries · 0 of N**, with **Select all**, **Clear** and **Invert**, and stays at the top as the list scrolls. The entries are in the tab's sections and chapters. Each row shows when it is due, its last review, how often it is shown and **Next card:** with the kind of card it shows next. **Start** is disabled.

- [ ] `each` The marked passage is cut with **…** after 100 characters, and its question is under it in italics. Check **lantern** and **windswept**. The header reads **Entries · 2 of N**, and **Start** can be selected.

- [ ] `each` Select **Open entry** (the info icon) on the **Oakhallow** row. Its entry view opens over the list, with **Edit** and **Delete**, and no **Go to** or **Find all**. Select **Edit**, change **Your definition** and select **Save**. The list is drawn again, with **lantern** and **windswept** still checked.

- [ ] `once` Select **Save as set**. A **Name** field shows above the list, and the footer has **Back** and **Save**, with no **Start**. Select **Save**. **Give the set a name** shows. Name it *Lantern words* and select **Save**. The start page lists **Lantern words** under **Saved sets** with **2 entries**, and it is selected.

- [ ] `desktop` Press **Enter**. The set's review starts with its two entries. Close the dialog.

- [ ] `once` Open the start page and select **Select entries**. Check the three passages, select **Save as set** and name the set *lantern words*. **Another set has this name** shows, since names ignore case. Name it *All my passages* instead and select **Save**. **Saved sets** lists **All my passages** before **Lantern words**.

- [ ] `each` Beside each set are a pencil and a trash.

- [ ] `once` Select the pencil beside **Lantern words**. The set editor opens with the name filled in and its two entries checked. Uncheck **windswept**, rename it *Lantern* and select **Save**. The start page lists **Lantern** with **1 entry**.

- [ ] `once` Select the trash beside **All my passages**. The **Delete set** dialog asks **Delete “All my passages”? Its entries are kept.** Select **Delete**. The set is gone, and the tab still lists the passages.

- [ ] `once` Select **Select entries**, select **Clear**, check **windswept** and select **Start**. Close the dialog, then open the start page and select **Select entries** again. **windswept** is checked, the entry last selected on this device. On another device, the same list opens with nothing checked.

---
## Export recall list

- [ ] `each` In the reader, select **⋯**, then **Export recall list…**. The dialog is titled **Export recall list**. It reads **N entries**, with no other text. A passage with no question and no hidden words is not counted. **Save to** shows `fixtures/Annotation Workhorse recall list.md`. **Chapters** shows when the entries are in more than one chapter. Select **Cancel**.

- [ ] `once` Open the command palette and run **Export recall list**. Select **Export**. A notice reads **Exported N entries to fixtures/Annotation Workhorse recall list.md**.

- [ ] `once` Open the note. It starts with `#flashcards/annotation-workhorse` and a link to the book. **lantern** has two cards, each with a line of `?`. One has the word on the front, the other its definitions with `___` in place of the word. Each dictionary's senses end with its name in italics after a dash, such as **— *WordNet 2025***. The Esker passage shows its hidden words in `==`. If the book has four words with a definition, each word also has a card with four numbered meanings, a line of `?`, then the correct meaning. No card has a blank line inside it.

- [ ] `once` Run **Export recall list** again. It reads **Every entry is already in the note**, and **Export** is disabled. Select **Cancel**.

- [ ] `once` Add a new word from Look-up. Run **Export recall list**. It reads **1 new entry, added to the note**. Select **Export**. The note ends with the new word's cards, and the cards above are unchanged.

- [ ] `once` In a vault with the Spaced Repetition plugin turned on, review the deck **flashcards/annotation-workhorse**. Each card shows its front, then its back. A **Fill in the blank** card shows its gap. Review one card. A `<!--SR:` comment follows it in the note.

- [ ] `once` Add another word and export again. The `<!--SR:` comment is still there, and the new word's cards follow it.

- [ ] `once` In **Settings → Orbis Reader → Recall list**, the **Export recall list** group has **Default folder for recall list notes** and **Deck tag**. Set the folder to **In the folder specified below** and type a folder. Set **Deck tag** to `cards`. Run **Export recall list**. **Save to** shows that folder, and it reads **N entries**. Select **Export**. The new note starts with `#cards/annotation-workhorse`. Delete it, and set both settings back.

- [ ] `once` Delete `fixtures/Annotation Workhorse recall list.md`. Run **Export recall list**. It reads **N entries**, every entry again. Select **Export**.

- [ ] `once` On Android, once the vault has synced, run **Export recall list**. It reads **Every entry is already in the note**. Select **Cancel**.

---
## In the reading data

- [ ] `once` In the reader, select **⋯**, then **Show reading data**. The header's line ends with **N recall entries**. Expand **Recall list**. Its count is the same. The entries are in book order under one header for each chapter, as on the **Recall list** tab. Each row shows when it is due, or **New**, then its definition or question.

- [ ] `once` Select the **lantern** row. The book opens at the sentence where **lantern** was saved.

- [ ] `once` With the reading data open beside the book, add a new word from Look-up. The **Recall list** count goes up by one without reopening the reading data. Delete the new word.

---
## Turning the recall list off

- [ ] `once` With `annotation-workhorse.epub` open on the Recall list tab, turn off **Enable the recall list** in **Settings → Orbis Reader → Recall list**. The rest of the page goes. In the book, the Navigator shows **Annotations** and has no Recall list tab, and the book shows no entries.

- [ ] `once` Select a passage selection. The marks bar has no **Recall**. Open a note. Note View has no **Recall**. Select a word and **Look up**. The Look-up dialog has no **Add recall entry** or **Recall entry**. The **⋯** menu has no **Export recall list…**, and the command palette offers no recall command. **Show reading data** has no **Recall list** section, and its header counts no recall entries.

- [ ] `once` On Android, once the vault has synced, the same is true. There is no Recall list tab, and no **Recall** on a passage selection.

- [ ] `once` Turn **Enable the recall list** on again. The Recall list tab comes back with every entry, and **Show recall entries**, if it was on, draws them in the book again.

---
## Deleting an entry

- [ ] `once` On the tab, select **Delete** (the **×**) on the **brindle** row. The **Delete recall entry** dialog asks **Delete “brindle”, with its review history?** Select **Delete**. It is gone from the tab.

- [ ] `once` Open the start page and select the pencil beside **Lantern**. Select **Open entry** on **lantern**, then **Delete** and confirm. **lantern** is gone from the list, nothing is checked and **Save** is disabled. Select **Back**. **Lantern** is still listed, dimmed, with **0 entries**. It cannot be started. Delete it with its trash.

---
## On a second device

These steps use two devices with the synced vault open, the Mac and Android, unless a step says otherwise.

- [ ] `once` On the Mac, add **weir** from Look-up. On Android, with the book open on the Recall list tab, **weir** shows once the vault has synced, without reopening the book.

- [ ] `once` On Android, review **weir** and answer **Got it**. On the Mac, the tab shows it as **Due in 2 days**.

- [ ] `once` On the Mac, save a set named *Shared*. On Android, the start page lists **Shared** under **Saved sets**.

- [ ] `once` On the Mac, set **Sentences for Fill in the blank** to **Only sentences you chose** in **Settings → Orbis Reader → Recall list**. On Android, the setting shows the same. Set it back. On the Mac, check **Shuffle all the cards** on the start page. On Android, the start page shows it checked. Uncheck it. On the Mac, uncheck **Show recall entries in the book**. On Android, the entries are still shown.

- [ ] `once` On the Mac, turn off **Hidden words** in **Settings → Orbis Reader → Recall list**. On Android, the setting is off too. Turn it back on there. On the Mac, with the page still open, **Hidden words** turns on and **Passage recall** is no longer locked.

---
## Clean up

- [ ] `once` Delete the passage selection and the note on the Tobin sentence. Close the book on every device, then delete every file in `fixtures/!orbis-data` whose name starts with `annotation-workhorse.epub.recall`. Delete `fixtures/Annotation Workhorse recall list.md`. Turn **Show recall entries** off, and leave every card type on.

---
## Done

Note each failure with the step, the device and what happened instead. Change a step here when the behavior it describes changes on purpose.
