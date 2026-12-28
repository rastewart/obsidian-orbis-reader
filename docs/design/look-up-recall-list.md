# Recall list

← [Design Docs](README.md) · [Look-up](look-up.md)

This design's status is in the [Roadmap](roadmap.md), and what is still undecided is in
[Open questions](#open-questions).

A reader who looks something up can keep it. One press in the Look-up dialog adds it to the book's **recall list**,
with the sentence it is in, where in the book it is, the dictionary senses found, and room for the reader's own
question and notes. Orbis then finds every other place it appears in the book, once, in the background. The entries
become flashcards and quizzes, for one book or for every book. The recall list is a feature of its own, beside marks
and notes, not a kind of annotation.

---

## Why

*As a reader, I want to keep what I look up, with the sentence it came from and what it means, so that I can
remember it.*

- **Look-up is where not knowing happens.** The reader has just selected the words and seen what the dictionaries
  say. Keeping them at that moment costs one press. Keeping them later means finding the place again.
- **The book supplies what a flashcard needs.** The sentence a word appears in is the best prompt for it, and Orbis
  already finds sentences for Select sentence and for listening.
- **It is a capability, not an enhancement** in the terms of the
  [Feature Development Guide](feature-development-guide.md), because it needs a new noun.
- **Nothing in Obsidian does it from a book.** The Spaced Repetition plugin reviews cards that a reader writes in
  notes. It does not collect them while reading. Some reader plugins save vocabulary (Tome Reader saves
  `word:::translation` for that plugin), according to their READMEs. Kindle's Vocabulary Builder collects every
  word looked up, from memory and not checked.

---

## Entries

**Each item in the recall list is an entry.** An entry is whatever the reader selected and kept:

| An entry can be | For example |
|---|---|
| A word | *obdurate* |
| A phrase | *red herring* |
| A name | *Miss Havisham* |
| A passage, such as a fact | *The Peace of Westphalia ended the Thirty Years' War in 1648.* |

The interface and the guide say **entry** wherever they need one item, as in the editor's title **Edit recall entry**,
*Delete this entry?* and *12 entries due*. *Term* and *word* would be wrong for half of what the list holds. A guide
sentence about what a reader selects says "a word, phrase or passage", as the Look-up page already says "a word or
phrase".

**A passage is a selection of more than five words, or of more than one word that ends as a sentence does**, with
`.`, `?`, `!` or `…`, and any closing quotation mark after it. Anything else is a word or phrase. Five is the longest
headword in Webster's 1913. WordNet has longer ones, up to eleven words, but a selection of six to eleven words is
nearly always a sentence or part of one, and a sentence is something to recall with a question, not to define. One
word with a full stop after it stays a word, since a selection dragged one character too far takes the full stop, and
*Mr.* ends in one. The rule is `kindOf` in `recall/recall-entry.ts`. The difference decides how an entry is matched (see
[One entry for one thing in a book](#one-entry-for-one-thing-in-a-book)), which cards it can make (see
[Reviewing](#reviewing)), and that only the reader can write a passage's question (see
[The entry editor](#the-entry-editor)).

**Which it is is decided when the entry is made, and stored.** If the rule changed in a later version, an entry
worked out again each time it was read could turn from a passage into a phrase, and how it is matched and which cards
it makes would change under the reader.

---

## Separate from marks and notes

The recall list is kept apart from annotations for three reasons:

1. **Text can carry only one passage selection or note** (see
   [Annotations](annotations.md#selection--tap-interaction-model)). An entry is often one word inside a passage the
   reader has already marked. As an annotation, it would be blocked there.
2. **An entry has a different life.** A mark records what the reader thought of a passage, and stays. An entry is
   something to remember, and is reviewed until it is known.
3. **Everything built on annotations stays as it is.** The Annotations tab, Generate notes, reading records, Save
   annotations as PDF and the clipboard commands do not change.

The recall list shares the machinery under annotations, not the concept:

- the anchor, a CFI range with the words it covers, as a note has (`Note.cfiRange`, `Note.selectedText`);
- the chapter, location and page stamped on it, as on a note;
- the deep link to a location;
- [Book annotation sync](book-annotation-sync.md)'s way of carrying changes between devices, in files of the recall
  list's own beside the `.orbis` (see [Where the recall list is stored](#where-the-recall-list-is-stored)).

**An entry shows in the book only when the reader asks**, and then in a way no mark is drawn, so the two are not
confused. Marks keep the tap. See [Showing entries in the book](#showing-entries-in-the-book).

---

## Adding an entry

### From Look-up

The Look-up dialog's action row gains an **Add recall entry** button after **Speak** and **Pronunciation**, which stay
together since both act on how the word sounds. It works as **Pronunciation** does. It is tinted when the book already
has the entry, and then it opens the entry instead of adding it.

**An entry already in the list opens its view over Look-up** (see [The entry view](#the-entry-view)). Closing the
view, or its **Edit** and then Save, Cancel or Delete in the editor, comes back to Look-up, where the reader was.
**Go to** and **Find all** go into the book, so they close Look-up as well, as opening a note from it does, and the
marks bar does not come back over a selection the reader has moved away from.

**One press saves, and editing comes after.** Pressing the button saves the entry at once and changes the button to
**Recall entry**. Checking definitions and writing one's own, or a passage's question, happen in the entry editor,
opened from the entry view's **Edit**. Two reasons:

- On a phone, a web destination sends the reader to the browser. An entry that was only a draft inside the Look-up
  dialog could be lost on the way back, if the dialog or Obsidian did not survive the switch. Once saved, nothing is
  lost.
- The view and the editor are the same dialogs wherever they are opened from, so there is one place to learn.

One press saves:

- **The words as selected**, and the **dictionary form** that answered, when a dictionary did. `lookupCandidates`
  already turns *running* into *run*. `DictionaryResult` does not say which candidate matched today, so it gains
  that.
- **The sentence.** The sentence that holds the selection, found as Select sentence and listening find sentences
  (`getReadingUnits`). A selection that spans sentences, as a passage often does, keeps all of them.
- **The location**, stored as a note stores it, with the CFI range, the chapter, the location and the page.
- **The senses found**, each copied with the name of the dictionary that gave it. A copy, because the dictionaries
  are downloaded on each device, and an entry saved on a device that has them must still show its meaning on one that
  does not. Keeping the dictionary's name also shows where each sense came from, in the editor, on the cards and in
  an export. How WordNet's CC BY 4.0 license applies is in
  [Look-up](look-up.md#where-attribution-goes-and-where-it-does-not).
- **The date.**

The command **Add or edit recall entry for selection** does the same from the keyboard, without opening the dialog. It asks the
dictionaries itself, as the dialog does.

**An entry no dictionary answered opens the editor once it is saved**, from the button or the command. A word then has
no definition until the reader writes one. A passage, which the dictionaries are not asked about, always opens it, for
its question. A word a dictionary answered is complete as it is, so the command only says it was added. Cancel in the
editor leaves the entry saved.

### The entry view

**An entry already in the list opens read-only first**, as a note does. A tap on an entry in the book, Look-up's
**Recall entry** button, the command **Add or edit recall entry for selection** on an entry already in the list, and
the Recall list tab's **Open** all open the view. Reading an entry while reading the book is a reminder, not an edit,
and the editor's text boxes and checkboxes are in the way of that. `RecallEntryView.ts`.

- **It closes on a click outside**, as the note view does, since there is nothing in it to lose. A tap on the book
  closes it. On a phone or tablet it ends above the bottom fifth of the screen, however long the entry is, so there is
  always book below it to tap. A long entry scrolls inside it.
- **A word's definitions scroll on their own**, decided with the reader 2026-12-06, once they pass about a third of the
  screen. Webster's runs to a page for a common word such as *lantern*, and Saved from, Go to and Find all were below
  the bottom of the view. Every dictionary's senses and the reader's own definition scroll together, so Saved from and
  Go to stay in sight under them. On a phone, the count and Find all can still be a short scroll below. Capping the
  Saved from sentence as well was considered and not done, since a sentence can run to several lines. The definitions
  are bare, with no box around them, as the rest of the view is.
- **What the card will show, in the order the editor has it.** A word or phrase: the entry, then **Definition**, the
  senses kept under the dictionary each came from and then the reader's own, under **Your definition** when there are
  senses above it. A passage: **Question**, then the **Passage** in the page's colors with the accent bar the book
  shows beside it, then **Extra context** when there is some. A word saved with a question before words stopped being
  given one shows it after the definition.
- **What it lacks**, in the accent color, as the Recall list tab says it: *Add a definition to review this* or *Add a
  question to review this*. Selecting it opens the editor.
- **Saved from**, with **Go to**, and the count, with **Find all**, as the editor had them before the view (see
  [Every place it appears](#every-place-it-appears)). Both close the view, and whatever it was opened from, and go
  into the book.
- **Delete** at the start of the button row and **Edit** at the end. Edit has the focus, so Enter edits, as the note
  view's pencil does. Delete or Backspace is Delete, which asks first.
- **Edit closes the view and opens the editor in its place.** Save, Cancel and Delete there close the editor and do
  not come back to the view, as with notes.

**The view is where the book is reached from, and the editor is where the entry is changed.** Go to and Find all were
in the editor at first. Going into the book from there left what was typed with nowhere to go. It was lost without a
word, then saved without a word. With them in the view, the editor has nothing that leaves, and Save and Cancel mean
what they say. A single dialog that saved on closing, with a **Done** button, was considered. It would have kept the
form in front of a reader who only wanted to be reminded, and given up Cancel.

**A new entry opens the editor, not the view.** One that needs finishing, a word no dictionary answered or a passage
without a question, is there to be finished. So does the accent line *Add a definition to review this* or *Add a
question to review this* in the Recall list tab and in the view.

### The entry editor

A dialog made with `createOrbisPopup`, as the note editor is. On a phone it fills the screen, with Delete, Cancel and
Save fixed at the bottom while the fields scroll, as the export dialogs do. It does not put the cursor in a field
there, so the keyboard stays down and as much of the dialog as possible shows. The reader taps a field to change it.
On a computer the cursor starts in a passage's question, or in a word's own definition when no dictionary gave one.
On a computer it is 680px wide, or 90% of the window when that is less, decided with the reader 2026-12-06. At 480px,
a long dictionary entry, each sense beside its checkbox, made a tall, narrow column. The view is as wide, decided the
same day, so Edit puts the editor in the view's place without the dialog changing size.
A line under the title says what review does with the
entry, so each field explains itself without a description of its own:

- For a word or phrase: *In review, you'll recall the definition from this entry or vice versa.*
- For a passage: *In review, you'll recall the passage from your question.*

The front of a card comes first and the back after it. A word is its own front, so its dialog starts with the entry. A
passage's front is its question, so its dialog starts there.

A word or phrase:

| Part | What it does |
|---|---|
| **Entry** | The words on the card: the dictionary form, or the selection when no dictionary answered. Shown, not edited. A word a dictionary knows is kept in its dictionary form, which its definitions and its search follow, so changing the text would leave the card saying one word and meaning another. A selection that took the wrong words is deleted and selected again. An entry edited before this keeps its text |
| **Definition** | Each sense saved, grouped by dictionary, each with a checkbox, then **Your definition**, a box for the reader's own. The senses checked and the reader's own are the back of the cards. With no senses, it says *No dictionary entry*, or *No dictionaries downloaded* on a device without them. When no sense is checked and the reader wrote none, a hint under the box says *Needed to review this entry*, or *Check or write a definition to review this entry* when there are senses to check. Unchecking every sense is allowed, for a word no dictionary sense fits |
| **Saved from** | Where the entry was saved, as the label reads on into it: *A HOME BY THE WEIR · page 12*, the contents entry it falls under and its page. The sentence is quoted under it, since a definition is often written from it. Without a contents entry or page, the sentence takes that line. Read-only, since it is the book's text. **Go to** is in the view, not here |
| **Delete** | At the start of the button row, in the destructive style, as the note view has it. Asks through the shared confirm dialog, as the Recall list tab's **×** does, then deletes the entry with its review history |

A passage:

| Part | What it does |
|---|---|
| **Question** | The front of its card. A text box two lines tall, so a long question wraps, and Enter starts a new line. While it is empty, a hint under it says *Needed to review this passage* |
| **Passage** | The passage, in a box several lines tall. The reader can trim it to the part worth remembering |
| **Extra context** | Optional. The reader's own text, shown under the passage on the back of the card, such as who is speaking or what just happened |
| **Saved from** | Where the passage is, as for a word. The sentence around it is shown only when it differs from the passage, since it is nearly always the passage itself |
| **Delete** | At the start of the button row, in the destructive style, as the note view has it. Asks through the shared confirm dialog, as the Recall list tab's **×** does, then deletes the entry with its review history |

**Nothing in the editor goes into the book.** **Go to** and **Find all** are the view's (see
[The entry view](#the-entry-view)), so **Save** and **Cancel** are the only ways out, and each does what it says. It
does not close on a click outside, as the note editor does not, since what was typed would go with it.

**A word or phrase has no question.** It is its own prompt, and the Reverse card already asks the other way, from the
definition to the entry. For a name, the reader's own definition makes that card: *town by the weir where Nell grew
up* → **Marrowgate**. A question would ask the same thing a second time. A word saved with a question before this was
decided keeps it, and the dialog shows the field after **Saved from** so it can be changed or cleared.

**The reader's own definition and a passage's extra context are one field**, `notes`, named for what it holds in each.

**A passage needs a question.** A word is its own prompt. The card shows *obdurate*, and the reader recalls what it
means. A passage gives no prompt. Its front and its back would both be the passage, and that tests nothing. The
**Question** field is how the reader turns a passage into something to recall, as the Spaced Repetition plugin's
`question::answer` does. A passage without a question is kept, listed with a prompt to add one, and not reviewed.

**Only the senses checked are kept.** All of them are checked when an entry is saved, so nothing is lost before the
reader chooses. An unchecked sense is dropped when the editor is saved, and the editor offers it again from the
dictionaries when this device has them. WordNet often has five or more senses for a word, and Webster's entries can
be long. Keeping them all would make the recall files large for nothing.

### From scratch

Decided and built 2026-12-05. A reader may want to remember something the book prompted without its words being the
thing to remember: a question about the plot, a fact, a word they thought of. **New entry**, beside **Review** in the
Recall list tab, and the command **New recall entry**, open the new-entry editor (`RecallNewEntry.ts`).

- **Two kinds, chosen at the top of the editor.** **Word or phrase**: its words, **Look up** to fill its definitions
  from the dictionaries, all checked, and the reader's own definition. It takes the word cards, apart from **Fill in
  the blank**, which has no sentence. **Question and answer**: the reader's question, the front, and answer, the back.
  It has one card, *Question and answer*. What was typed in each kind is kept while the reader switches between them.
- **Made at the page the reader is on**: the reader's current place, with the chapter, location and page a note
  carries. It is listed under that chapter, its row goes there, and **Show in context** shows that page's paragraph,
  which is often what prompted it. The entry view and the editor name it as **Made at**, with no sentence quoted.
- **Marked `own`**, with no selected words and no sentence, so nothing in the book is marked as its saved place. An own
  word is still searched for, so the count, **Find all** and the dots in the book work if the book has it.
- **Nothing is saved until Save**, and a click outside does not close the editor. **Save** is refused, with the field
  focused, while the word or the question is empty. A question without an answer is kept but not reviewed, and its row
  says *Add an answer to review this*.
- **A word already in the list is not made again.** Its entry opens instead, with a Notice saying so, as selecting
  the same word in the book opens it.
- **Questions and answers are a third section** of the Recall list tab and the Select entries list, shown once there
  is one, since most lists are of the book's own words.
- **An older version skips a question and answer**, as it skips any kind of entry it does not know. It does not show
  it, and nothing else is lost. An own word is a word to it.

### Not adding automatically

**Every entry is added by the reader**, with the Look-up button or the command. An earlier version of this design had
a switch per book, **Add to recall list automatically**, that added every look-up a dictionary answered. It was
dropped on 2026-12-02, while building the Recall list tab:

- **It was the only reason for a second state.** Entries added for the reader had to be marked **New**, listed first,
  and kept or discarded at their first review. Without the switch, every entry is one the reader chose, and none of
  that is needed.
- **Adding is already cheap.** One press in Look-up, or one command.
- **It took the top of the tab**, where the **Review** button goes, for a setting a reader would rarely change.
- **It risked filling the list with noise.** Look-up is used for much that nobody means to remember, such as a
  character's name, a place, or a word checked in passing, and reviewing noise teaches a reader to ignore the list.

**The file format keeps room for it.** The book's settings record, of kind `recallSettings`, is still written and read
by the rebuild, with `addAutomatically` always off. A per-book setting can be added later without changing the format.

Orbis finding hard words in a book by itself, as Kindle's Word Wise does, is a different feature. It needs
word-frequency data, and it is not in this design.

---

## One entry for one thing in a book

Matching does two things. Looking up something the book's list already has opens the existing entry rather than
adding a second. And the Look-up button can show, tinted, that it is already there.

**What counts as the same depends on what was selected:**

| Selected | Matches an entry with | Example |
|---|---|---|
| A word or phrase a dictionary knows | The same dictionary form | *running* and *runs* match *run*; *mercies* matches *mercy* |
| A word, phrase or name no dictionary knows | The same words, ignoring capitals, extra spaces, quotation marks around them and a final *'s* | *Miss Havisham*, *miss havisham* and *Miss Havisham's* are one entry |
| A passage | An overlapping place in the book | Two selections of one passage, a few words apart at either end, are one entry |

- Look-up's stemmer is simple. It handles plurals and *-ing*, *-ed* and *-ly*, not irregular forms, so *ran* is a
  separate entry from *run*. The reader can merge them by hand later if that is worth building.
- A final *'s* is dropped because the search for every place an entry appears finds *Pip's* for *Pip* (see
  [Every place it appears](#every-place-it-appears)). Looking up the possessive opens the entry the search already
  treats as the same.
- A passage is matched by place because a reader is unlikely to select exactly the same words twice, while two
  selections of one passage cover the same spot.
- **A match adds nothing.** The entry keeps only the sentence saved with it. Every other place it appears in the
  book comes from [Every place it appears](#every-place-it-appears), so there is nothing to collect by hand.

**An entry has an id, minted when it is made, and its words are not it.** The reader can change an entry's words, and
words can contain characters a file name cannot. This follows the pronunciation glossary (see
[Multi-device sync](multi-device-sync.md#sync-owns-the-glossary)).

**Two devices adding the same thing while apart make two entries.** Each minted its own id, so the merge keeps both,
as it keeps two glossary entries for one word. Unlike the glossary, two entries for one thing do not make anything
behave differently on two devices, so they can be combined rather than one thrown away. The rule to settle while
building is that the entry made first stays and takes the other's checked senses, question and notes, and the other
is deleted. The rule must give the same answer on every device without either asking the other, as
`sync/glossary.ts` does.

**The same word in another book is another entry.** It has its own sentence and its own history. The Look-up dialog
can say *Also in the recall list of* and name the other book.

---

## Every place it appears

**Orbis finds every place an entry appears in the book once, and keeps the list.** The book's text does not change,
so there is no reason to search it again each time the reader opens an entry.

What the list gives:

- **The count and the first place at once**, in the entry view and in the Recall list tab. For a character, the
  first place is usually where they are introduced. It is never later than the sentence the entry was saved from, so
  showing it gives nothing away.
- **More Blank cards.** The Blank card can use any sentence the entry appears in, not only the one it was saved from
  (see [Reviewing](#reviewing)).
- **No spoilers in review.** A card uses only sentences before the place the entry was saved, unless the reader says
  the whole book may be used (see [Cards](#cards)).
- **A start on a bigger idea.** Finding any selection elsewhere in the book from Look-up is on the
  [Roadmap](roadmap.md), with its own questions about spoilers. For anything in the recall list, this list already
  has the answer.

**One pass for all of a book's entries.** After the book opens, while the reader is not turning pages, Orbis reads
each section once and looks for every entry that no device has searched for yet, as book search walks the sections
today. A new entry is then searched for on its own. Until an entry has been searched for on this device, or another
device's results for it have arrived (see [The index files](#the-index-files)), the editor and the tab show only the
sentence saved with it.

**How an entry is found** depends on what it is:

| Entry | Found by | Example |
|---|---|---|
| A word or phrase a dictionary knows | Each word in the book taken back to its dictionary form with Look-up's word-ending rules (`lookupCandidates`), and compared with the entry's | *runs* and *running* are found for *run*, but *ran* is not |
| A word, phrase or name no dictionary knows | The entry's words, as whole words, ignoring capitals | *Pip* finds *Pip's*, but not *pipe* |
| A passage | Not searched. It appears once, and the place it was saved from is enough | |

A word no dictionary knows is searched for by the entry's words. The editor does not change them, but an entry
edited before it stopped allowing that is searched for by its edited words.

**How the search runs**, as built (`RecallIndex.ts`, with the matching in `find-places.ts`):

- **Results already saved are read as the book opens.** Only a search waits, until three seconds after the book
  opened, so it does not compete with the first pages. It then reads one section per idle moment of the main thread
  (`requestIdleCallback`), so it never holds up a page turn.
- **Each section's sentences come from `getReadingUnits`**, as Select sentence's do. Each run of as many words as an
  entry has is compared, so one pass looks for every entry at once. Words are split at spaces and at dashes, so
  *Havisham—who* holds *Havisham*.
- **Each place is the words found**, not their whole sentence, so **Find all** outlines them. The sentence is kept
  beside it.
- **Every device's index file is read again before each search**, so results another device sent are used rather
  than searched for again.

### Finding every place

**Find all**, in the entry view, shows every place the entry appears as book search's results, and goes to the
first. The search bar's arrows, its Enter, and the Navigator's Search tab then step through them, as they do any
search's results. The query shown is the entry's words, so Enter steps on, and changing the query runs an ordinary
search. While its results are showing, the search bar's kind indicator is the recall list's glyph, labeled *Where
the recall entry appears*, in place of the book glyph, since what the list holds is the entry's places.

**The results are the index's places, not a new search for the words** (`SearchController.showPlaces`). Book search
matches text: it does not know word endings, so for *run* it finds *run* but not *running* with Whole word, and finds
*brunch* without it. It also looks within one run of text at a time, so it misses a phrase split by formatting. Using
the index's places, the search bar's *1 / 113* agrees with the editor's *113 times*.

**Each place records its chapter** as it is found, the contents entry it falls under, as book search heads its own
results (`entryAt`). The results are grouped under it. Recording it was the change that made the rules version 2.
Version 4 puts a file that carries on a chapter from the file before it in that chapter, as book search does.

### The index files

**Each device keeps what it found in a file of its own**, `<book>.recall-index.<deviceId>.json`, in `!orbis-data/`
beside the book's other files (see [Reading Progress & Sync](reading-progress-system.md#file-layout)). It is not in
the recall files, because it can always be found again from the book, and a common name can appear hundreds of
times, which every save of an entry would then carry. For each thing searched for, the file holds the place and the
sentence of each occurrence, in reading order. The sentences are kept so that review across books does not have to
open every book.

**Each set of results is labeled** with what was searched for, the version of the matching rules, and the SHA-256
hash of the book file. What is found depends only on those three, so any device's copy is right for what it holds.

**The SHA-256 hash identifies the book file.** The same file gives the same hash on every device, and any change to
it gives a different one. A book downloaded again with the same bytes keeps its results, and a book made again from
Markdown is searched again, as it should be, since its text may have changed.

- **It costs no extra reading.** The reader already reads the whole book file into memory when it opens a book, and
  hands foliate the bytes as a `File`. `OrbisReaderView` keeps that `File` while the book is open (`bookBlob`), for
  every format, and the hash is made from it the first time the search needs it. That costs a temporary copy of the
  bytes, but no second read.
- **Only a book with a recall list is hashed**, when its first search runs. A book without one is never hashed.
- **Keeping the `File` costs memory only for some formats.** foliate's zip loader keeps it anyway for EPUB and CBZ
  (`BlobReader` in foliate's `view.js`). For MOBI and FB2, holding it keeps the bytes in memory while the book is
  open, a few megabytes for a typical book. It is let go when the book closes.
- **It is built in.** `sha256Hex` (`src/reader/tts/asset-integrity.ts`) makes it with the browser's own
  `crypto.subtle`, as Orbis already does for downloaded fonts. MD5 would work as well, but `crypto.subtle` does not
  offer it, so it would need code of its own.
- **Size and modified time are not enough.** Whether a file's modified time survives the trip to another device
  depends on the sync tool.
- **If hashing the largest books is slow on a phone** (see [To check while building](#to-check-while-building)), a
  device can keep the hash with the file's size and modified time, and hash again only when they change. On one
  device, they are reliable.

**A device reads every device's index file for the book, and searches only for what none of them has.** For each
entry, it uses any copy whose labels match. It writes only the results of searches it ran itself, and never copies
another device's results into its own file. So the files usually hold results for different entries:

1. A reader starts a book on the Mac and adds 50 entries. The Mac searches for them, and its file holds all 50.
2. On the phone, Orbis reads the Mac's file, finds all 50, and searches for none.
3. The reader adds 10 entries on the phone. The Mac's file does not have them, so the phone searches for those 10
   and writes them to its own file.
4. Back on the Mac, Orbis reads both files and has all 60 without searching.

The details:

- **There is no combined index file.** The recall files and the `.orbis` are rebuilt to decide between devices, with
  the newest change winning and deletions applying. The index has nothing to decide, since any copy is right, so a
  combined file would only be a second copy of the largest data, written by every device. The location files
  (`<book>.location.<deviceId>.json`) are read the same way, from every device, with no combined file.
- **No device copies the others' results.** Copying would make every file complete in time, so a file from a device
  no longer used could be deleted, but it would cost a full copy of the index per device.
- **Results are kept by what was searched for, not by entry.** The same word in two entries made on two devices is one
  search.
- **Two copies are harmless.** Two devices that add the same entry before either has synced both search, and both
  keep the results. It costs a little space.
- **Saved in batches.** A device's file changes when an entry is added, when an entry no dictionary knows has its
  words changed, and when results no entry uses are dropped. Saving on every change would rewrite the file each time
  a reader adds several entries in a row, so it is saved ten seconds after the last search ends, or when the book
  closes. It is written without indentation, since it can be the largest of the book's files. A lost save costs only
  a search.
- **Each device cleans up only its own file.** It drops results that no entry uses when it next saves. A device the
  reader no longer uses leaves its file as it was. Its unused results are ignored, so it costs only space.
- **Searched again when the rules or the book change.** A device with newer matching rules ignores copies made under
  older ones, searches for every entry again, and writes them all to its own file. Older copies then matter only to
  devices still on the older version. A book file that is replaced has a new hash, and is searched again the same
  way.

---

## What an entry holds

```ts
interface RecallEntry {
  id: string;
  /** The words on the card, which are the dictionary form, the selection, or what the reader typed. */
  text: string;
  /** A word or phrase, a passage, or a question and answer the reader wrote, decided when the entry is made. */
  kind: 'term' | 'passage' | 'card';
  /** The dictionary form that answered, lower-cased. Absent when no dictionary answered. */
  headword?: string;
  /** The reader's question, for a passage, which is not its own prompt. */
  question?: string;
  /** Where in the book the entry was saved. Other places are in the index files (see "Every place it appears"). */
  source: RecallSource;
  /** The senses the reader kept, copied from the dictionaries. */
  senses: RecallSense[];
  /** The reader's own text, as Markdown: a word's own definition, or a passage's extra context. */
  notes?: string;
  /** The kinds of card the reader chose in the editor. Absent means every kind the settings allow. */
  cards?: RecallCard[];
  /** Sentences elsewhere in the book the reader added for Fill in the blank, with This sentence's Add. */
  sentences?: { cfi: string; sentence: string; words: string }[];
  /** Which sentences Fill in the blank uses, 'chosen' or 'furthest'. Absent means it follows the setting. */
  blankFrom?: 'chosen' | 'furthest';
  /** For a passage, the places of the words hidden on a Hidden words card, among its words split at spaces. */
  hidden?: number[];
  /** Made from scratch, at a page, not from selected words. See "From scratch". */
  own?: true;
  /** When Export recall list wrote it to a note, so a later export leaves it out. */
  exportedAt?: number;
  createdAt: number;
}

interface RecallSource {
  cfiRange: string;
  /** The words as selected. */
  selectedText: string;
  /** The sentence or sentences holding them. */
  sentence: string;
  chapter?: string;
  chapterHref?: string;
  loc?: number;
  page?: string;
}

interface RecallSense {
  /** The `DictionarySource.id`, `webster` or `wordnet`. */
  dictionary: string;
  pos?: string;
  text: string;
  examples?: string[];
}
```

Whether an entry is a passage is stored in `kind` (see [Entries](#entries)).

**An entry with nothing to ask is kept but not reviewed**, such as a passage without a question, or a name with no
senses checked and no definition of the reader's own. The list shows it with a prompt to add what it lacks.

---

## Where the recall list is stored

**In files of its own, beside the book's `.orbis`** in `!orbis-data/`:

| File | Written by | Holds |
|---|---|---|
| `<book>.recall.<deviceId>.json` | That device | Its changes to the book's entries, its saved sets and the book's recall settings, and its reviews |
| `<book>.recall.json` | Rebuilt on every device | The entries, the settings, every device's reviews together, and the saved sets |
| `<book>.recall-index.<deviceId>.json` | A device that searched the book | Every place each entry appears (see [The index files](#the-index-files)) |

**Changes travel as Book annotation sync carries annotations**, in these files instead of the marks files. An entry
added, edited or deleted is a record of kind `recall` in this device's recall file, with the version the sync engine
gives every record. The book's recall settings are one record of kind `recallSettings`, as a book's preset is one
record of kind `preset`. A set the reader saves is a record of kind `recallSet`, holding its name, its entry ids and
when it was made. Nothing offers a setting yet (see [Not adding automatically](#not-adding-automatically)). The
rebuild works as it does for the `.orbis`. The newest record for each id wins, a winning deletion removes the entry,
the same inputs give the same file, and it is written only when it differs. A set loses the ids of entries that no
longer exist as it is rebuilt. A reader needs no setup for it, as for annotations.

**Not in the `.orbis` or the marks files**, for three reasons:

- **The versions already released cannot delete the list.** A version that rewrites the `.orbis` might drop a
  `recallList` it does not know, which would delete every entry on every device. Released versions never open the
  recall files, and their rebuild never meets a record kind it does not know.
- **Nothing else is rewritten.** Adding an entry or answering a card does not rewrite the `.orbis` that the Library,
  Generate notes and the data view read.
- **The `.orbis` stays the size it is.**

The cost is two files per device for a book that has a recall list, and the index files. A book with no entries has
none of them.

**Not one file per entry.** Sync already merges entry by entry, since each change is a record with its own version,
so files per entry would not make it finer. They would cost files instead:

- **One file per entry written by every device** would leave the vault's sync tool to choose between two edits of
  the same file. One of them would be lost, or the tool would keep a conflict copy, and Orbis could not merge them.
  Each file in this design has one writer, so that never happens.
- **One file per entry per device**, as [Multi-device sync](multi-device-sync.md) does, avoids that, and its cost has
  been measured. On Android, 291 such files cost about 0.8 s of reading each time Orbis returns to the window, about
  3 ms a file (see the [Roadmap](roadmap.md#ongoing)). One book with 300 entries on three devices would be 900 files,
  nearly 3 seconds at that rate.
- **A book's files move with it.** That is a handful of files today, and would be hundreds.

**Per book, not one list for the vault**, for three reasons:

- An entry comes from a book, and its sentence is a place in that book.
- Its files move, are renamed and are deleted with the book, through the sidecar handling the `.orbis` already has.
  `SIDECAR_SUFFIX` in `src/sidecar-names.ts` gains the three new names.
- The vault-wide alternative, [Multi-device sync](multi-device-sync.md), has to be turned on, and publishes one file
  per item per device. That design rules out "anything generated per book" for its file count, and a recall list is generated per book.

**Reviewing across books reads every book's `<book>.recall.json` and index files**, as the Library reads progress
from every book's `.orbis`.

**Deleting a book deletes its recall list**, with its annotations. The export (see
[The Spaced Repetition format](#the-spaced-repetition-format)) keeps a copy outside the book.

---

## Review history

A review is one answer to one card:

```ts
interface RecallReview {
  entryId: string;
  at: number;
  /** The card shown. See "Reviewing". */
  card: 'meaning' | 'reverse' | 'blank' | 'choice' | 'question' | 'hidden';
  result: 'again' | 'hard' | 'good' | 'easy';
}
```

**Reviews are added up, not decided**, like the reading-speed samples in
[Book annotation sync](book-annotation-sync.md#the-rebuild). Each device owns the reviews it recorded, in one record
of kind `recallReviews` in its recall file. The rebuilt `<book>.recall.json` holds every device's reviews together,
as the `.orbis` holds every device's reading-speed samples. Two devices reviewing while apart both count, and no
review overwrites another.

**A deleted entry's reviews go in two steps.** The rebuild leaves out the reviews of any entry that no longer exists,
at once. Each device then drops them from its own `recallReviews` record when it next saves, since a device writes
only its own record.

**Saved at the end of a review**, not after each card. Saving after each card would rewrite the device's recall file
once per answer, and the sync tool would upload it each time. A review left unfinished saves what was answered when
it closes.

**When an entry is next due is worked out from the history, and never stored.** Every device works out the same
answer from the same reviews, so there is nothing to sync and nothing to conflict. It also means the method can
change later, from simple boxes to FSRS, say, with no migration. The new method reads the same history.

**The method is boxes** (the Leitner system). An entry moves up a box on **Got it** (`good`) and two on **Easy**,
and back to the first box on **Forgot** (`again`). **Hard** keeps it where it is. Each of the seven boxes has a gap of
1, 2, 4, 8, 16, 32 or 64 days, and an entry is due on the calendar day its box's gap ends after its last review (see
[Reviewing when the reader likes](#reviewing-when-the-reader-likes)). The first build had no last box and counted 24
hours rather than days. It is simple to explain and to test. Anki's method (the Spaced
Repetition plugin uses a variant) and FSRS are the alternatives, and either can replace it later.

**The history grows for as long as a reader reviews.** How large it gets, and whether old reviews should be
summarized, is a check for the build (see [To check while building](#to-check-while-building)).

---

## Finding the recall list

**A Recall list tab in the Navigator**, for the open book, is where the reader finds what they have added. At the top
is the switch for showing entries in the book, then a **Review** button with how many entries are due beside it. Review
opens the review's start page (see [Reviewing when the reader likes](#reviewing-when-the-reader-likes)). Below them are
the book's entries:

- **In two sections, Words and phrases and Passages**, and a third, **Questions and answers**, once the reader has
  made one (see [From scratch](#from-scratch)), each collapsible with a count, as the Annotations tab's
  Bookmarks, Passage selections and Notes are. A word is reviewed by its definition and a passage by its question, so
  the two read differently down one list. A book with no entries shows a line saying how to add one instead.
- **In the order they appear in the book, under a header for each chapter**, as the Annotations tab's marks are.
  The two tabs share the code that draws sections and chapter headers (`saved-sections.ts`).
- **Each row shows the entry and one line under it**: a word's first definition, or the reader's own when no
  dictionary's is kept, or a passage's question, or how many of its words are hidden. An entry that lacks it says so
  in that line, in the accent color, *Add a definition to review this* or *Add a question or hide words to review
  this*, since it is not reviewed until it has one. Each row also says how many times the entry appears in the book
  (see
  [Every place it appears](#every-place-it-appears)).
- **The row goes to where the entry was saved**, closes the Navigator and flashes the place, as every other
  Navigator tab's rows go to their place. It once opened the entry editor instead, which broke that habit.
- **Open** (an info icon) and **Delete** are buttons on the row, revealed on hover as the Annotations tab's **×** is,
  and always shown, dimmed, on a touch screen. Open opens the entry view, with **Find all** and **Edit**. It was a
  pencil that opened the editor until the view was made, and became Open so that Find all can still be reached from
  the list. A pencil would say it edits. The accent line *Add a definition to review this* or *Add a question or
  hide words to review this* opens the editor itself, since that is when a reader is in the list to finish an entry.
- **Delete asks first**, through the shared confirm dialog, since the entry's review history goes with it. The entry
  view's and the editor's Delete ask the same question.
- **The rows are the Annotations tab's rows** (`.orbis-saved-item`), so they look the same and the Navigator's arrow
  keys walk them.

The tab is drawn by `RecallListPane.ts` and driven by `RecallController`, which redraws it whenever the list changes
while it is showing, here or on another device.

**The reading data lists the entries too**, in a **Recall list** section after Notes, decided with the reader
2026-12-07. The recall list is the book's own data, kept in `!orbis-data` beside the .orbis file, so the page that
shows the rest of it shows this. One section in book order under a header for each chapter, each row's lines drawn as
the tab's row draws them, decided with the reader the same day. The line saying what an entry lacks
does not open the editor there. See [Orbis Data View](orbis-data-view.md#recall-list-renderrecall).

**A Recall list view across books** is not built. It is deferred, and to be designed before it is built, decided 2026-12-05, since
it touches Choice's wrong answers, saved sets and where a review across books starts. The first idea was a view
opened by a command **Review recall list**, in the main window as the Library is, listing every book's entries,
filtered by book, reviewing the due entries of all of them.

From the book, the Look-up button opens an entry that is already in the list, and the command **Open Recall list
tab** opens the tab.

### A sixth Navigator tab

**The tab goes in the Navigator's strip right after Annotations**, since both hold what the reader kept from the
book. Linked vault notes and Stats move one place along. The tabs are icons only, sharing a panel at most 300 pixels
wide (`.orbis-toc-panel` in `styles.css`), so a sixth icon still gets about 50 pixels.

- **The limit is telling the icons apart**, not the width. Six icons without labels are probably fine. Seven or
  eight is likely where readers start pointing at each to find out which is which.
- **Vertical tabs are a decision for when that comes**, as a design of its own. A column of icons down the side
  takes 40 to 50 pixels from a panel that is narrow on a phone, so chapter titles and search excerpts would wrap
  more. With labels, it takes much more.
- **The tab is always shown**, even for a book with no entries. Showing it only when there are entries would move
  the icons after it, and a reader finds a tab by where it is.
- **No switch to hide it.** The Navigator once had switches to show and hide its tabs, and they were removed. Commands
  open the Navigator on a named tab, so a hidden tab could be opened with no icon to show where the reader was, and
  an unused icon in a panel the reader chose to open gets in nobody's way (`ReaderPanels.ts`). Both reasons hold for
  the Recall list tab.

---

## Showing entries in the book

Decided 2026-12-03. The switch, the dots, the bar, a tap on text with no mark (`RecallMarks.ts`) and the **Recall**
button (`recall-button.ts`, `recall-menu.ts`) and **From your note** are built. How it reads and how the taps feel are to be tried on devices,
and this section changes with what that shows.

**The dots are one entry in each section's overlay**, under a key of its own, so foliate redraws them whenever the
page lays out again. The entry's own range is empty, so foliate's hit test never finds it and a tap on a mark under it
still reaches the mark. The boxes are measured in its draw function from the entries' own ranges, and a tap is tested
against those, a passage's as well as a word's.

**The passages' bars are in a layer of the reader's own**, over the book and the page-arrow strips beside it, as the
note icons' layer is. They were first in the overlay too, which covers only the book's columns and reaches half the
gap between them. At a margin of 0 there was no room left of the text, and the bar was cut off. The bars are placed
again when the overlay redraws, the book scrolls, a page turns and the book settles at a new place.

**One switch, off at first.** **Show recall entries in the book** is a checkbox at the top of the Recall list tab. The
command **Toggle recall entries in the book** and **Show recall entries** on Reading behavior flip the same switch. The
setting moved there from Look-up, and its name and description were shortened, 2026-12-05. It is one switch for every book,
since it is a choice about how the reader reads, and it is off until the reader turns it on, so a reader with many
entries does not open a book full of marks without knowing why. With it off, the book is as it is without a recall
list. It is kept on each device and not synced, as the note icons' switch is (`orbis-notes-visible` in local storage),
since a phone's small page and a computer's large one may want it differently.

- **Not the note icons button.** That button shows a strip beside the page, and the book gives up the strip's width
  for as long as it is on. Entries take no space. Tied to it, turning entries on would narrow the page, and a reader
  could not have one without the other.
- **In the tab, not the toolbar.** A reader looks for the switch where the entries are, and the toolbar has no room
  to spare. The command and the setting are the other ways to it.

**Words and phrases have a dotted underline**, in Obsidian's accent color, at every place the book was found to have them
(see [Every place it appears](#every-place-it-appears)), so what the reader sees agrees with the count and with
**Find all**.

- **Dotted, because no mark is.** A mark's line is an underline, a double underline, a squiggle, a strikethrough or
  a box. A triple underline was considered and is too close to the double underline at reading size.
- **The accent color, not a highlight color**, so it never reads as a highlight and stands out on any theme. The page's
  text color, faded, was tried first, and the dots were too faint beside the bars.
- **Only what is on screen is drawn**, a few places a page, however many the book has.
- **Before the search ends**, only the place the entry was saved is shown, and the others come when it ends.
- **Under a mark drawn as a line**, the dots go just below the mark's line, so both are seen.

**A passage has a thin bar in the left margin**, in the same color, beside the lines it covers. Dots under a whole
paragraph would be heavy to read.

- **8 pixels from the text**, at any margin. At a margin of 0 it is in the page-arrow strip.
- **At the text column's edge**, not where the passage's first line starts, so the bar is straight when a passage
  begins partway through a line. A passage across two columns or two pages has a piece of bar in each.
- **Beside the text, not on it**, so a passage that is also marked shows the mark and the bar, and dotted words in it
  show their dots too.
- **Only where it was saved.** A passage is not searched for.
- **Two passages that overlap** have their bars side by side, the second a little further out.

**Marks and notes keep the tap.** A tap on a mark or a note does what it does without a recall list, and the recall
list is reached through a button there (see below). Only text with no mark takes a tap for an entry, and only while
the switch is on.

| Tapped on, with the switch on | Result |
|---|---|
| Dotted words with no mark | The entry view |
| A passage's text with no mark | The entry view |
| Dotted words inside a passage | The word's entry view, not the passage's. The narrower entry wins, and a finger beside a dotted word in a passage means the word |
| A mark or a note | As without a recall list, with a **Recall** button |
| The bar | Nothing. It is too thin to tap |

**The Recall button** is on the bar a tap on a highlight opens, and in Note View. It acts on the whole of the mark or
note, not the spot that was tapped, which a finger on a phone cannot choose between, and which the book engine reports
only one item for.

| The highlighted or noted text | The button |
|---|---|
| Is not an entry, and has none in it | **Add**, which saves the entry and opens the editor, as Look-up's button does |
| Is an entry | Tinted. Opens its view |
| Has entries in it, and may be one too | Tinted. A short menu of the entries in it, then **Add this passage** or **Open this passage**. Each opens the entry view, or the editor for a passage just added |

- **What counts as in it.** A word or phrase whose places the search found inside the text, or, before the search
  has found them, one whose words are in the text. A passage whose place is inside it. `RecallController.recallAt`.
- **The text's own entry** is the one a selection of the same text would find (`findSame`), or a word found at
  exactly that place, so a mark on *running* finds the entry *run*.
- **The menu is a small Orbis dialog by the button**, as the list of marks is, not an Obsidian menu, which sits below
  Orbis's dialogs and focus mode and would open behind Note View. Each entry shows the line the Recall list tab
  gives it, under its words. A line divides them from the last row, which opens or adds the text's own entry: **Open
  this passage** or **Add this passage**, or **Open** or **Add** with the words for a phrase.
- **From Note View, the entry opens over the note**, and Go to or Find all close the note too, as from Look-up.
- **On the marks bar, the bar closes first**, as it does for Look up.

This is also how a reader makes an entry from a mark or a note in one press. Selecting the words and choosing **Look
up** still works, as it did.

**From your note.** When the entry is a note's own, the one Note View's **Recall** button would find for it, the
editor shows the note in a read-only **From your note** block, for the reader to select and copy from into the entry's
fields. However the editor is opened: from Note View, the Recall list tab, Look-up or a tap on the entry in the book.
A note is the reader's notes on the passage whatever they were doing when they opened the entry, so it is decided by the
entry rather than by where the reader came from. Decided 2026-12-04, after the first build showed it only from Note
View. Each note on it has a box, under **From your notes** when there are more than one. They sit above the fields,
under the editor's opening line, in boxes that scroll past about six lines. They are not saved with the entry and
keep no link to the note, so there is no second copy to drift from the first. A word picked from the menu is not the
note's own, so its editor shows none. `RecallController.notesOn`. A field of the entry's own was considered, and would
have been one more field on a full screen, a name hard to tell from **Your own definition** and **Extra context**, and
a copy kept in the synced files.

---

## Reviewing

**A review starts** from the Recall list tab or the Recall list view (see
[Finding the recall list](#finding-the-recall-list)).

**Built for one book**, with **Meaning**, **Reverse**, **Blank** and **Choice**, and **Question** and **Hidden words**
for a passage (see [Cards](#cards)). A review across books waits for a design of its own. The cards
are worked out in `src/recall/cards.ts`, and the review is `RecallReviewDialog.ts`:

- **A dialog over the book**, as the entry view is, and nothing in it leaves for the book. On a computer, a card in
  landscape. On a phone, the whole screen. A click outside does not close it, since a stray tap would end the review.
  Its × and Escape do, keeping what was answered.
- **It opens on a start page**: **Due today**, **All entries** or **Select entries** (see
  [Reviewing when the reader likes](#reviewing-when-the-reader-likes)). An entry never reviewed is due at once. An
  entry answered **Forgot** is not shown again in the same review.
- **The cards take turns in this order**: for a word or phrase, **Meaning**, **Blank** when a sentence makes one,
  **Reverse**, then **Choice** when the book has enough other entries with a definition. For a passage, **Question**, then **Hidden words**. Each review shows the card after the one the entry's last review showed, among the kinds the
  settings and the entry allow (see [Choosing the cards and the choices](#choosing-the-cards-and-the-choices)).
- **Blank is offered for a word or phrase**, whose back is its definitions. A passage is reviewed by its question, or
  by the words the reader hid in it.
- **A Reverse card's front takes the entry's own words out of its definitions**, as `___`, since Webster's examples
  often quote the word.
- **Under how far through the review is, a line names the kind of card**: *Definition*, *Word from definition*,
  *Fill in the blank*, *Multiple choice*, *Passage recall* or *Hidden words*. Renamed, and moved from above the front, 2026-12-05. The first build
  asked a question above each front, as *What does it mean?*. The names are kept for now, decided 2026-12-05.
- **The Recall list tab's Review button** is below the switch, with how many entries are due beside it. It is never
  disabled, since a review can be of every entry or of the ones selected. The first build disabled it when none were
  due.

### Reviewing when the reader likes

Proposed 2026-12-04, after the reader tried the first build. Built in steps. The first step, the same day, is the
larger card, the answers' names with the next review under each, the status in words on the card and on the tab's
rows, **Show in book** (now **Show in context**) under the card, seven boxes with **Easy** going up two, and calendar
days (`schedule.ts`, `review-status.ts`). The second is the start page, **Select entries** remembering the entries
last selected, and **Skip** (`RecallReviewDialog.ts`). Saved sets were built 2026-12-05. The **Review schedule**
setting is still to come. The reader found that a review could only be of what was due, could not be practised, and
that **Again**, **Hard**, **Good** and **Easy** did not say what they do. It changes how a review starts, adds
**Skip**, shows where each entry stands, names the answers by what they do, lets the reader set the schedule or have
none, and makes the card larger. The answers' names, keeping **Easy**, and the start page coming back at the end of a
review were decided the same day. The **Review schedule** setting is deferred, decided 2026-12-05.

**Why a schedule at all.** The ideas behind spaced review are well established, and the exact gaps are not.

- **Forgetting follows a curve**, steep at first and then flatter, as Ebbinghaus measured in 1885. Each review
  flattens it.
- **Spaced reviews beat the same reviews crammed together.** It is among the most replicated findings in learning
  research (Cepeda and others reviewed hundreds of studies in 2006).
- **Recalling beats rereading.** Answering from memory before seeing the answer strengthens memory more than reading
  it again (Roediger and Karpicke, 2006). That is why a card is turned only after the reader has tried.
- **Gaps should grow as an entry is learned.** The best gap depends on how long it is to be remembered (Cepeda and
  others, 2008).
- **The doubling gaps are a rule of thumb**, from Leitner's box system of the 1970s. Anki's older method (SM-2) was
  tuned by its author on his own learning. FSRS is fitted to large numbers of real reviews and aims for about a 90%
  chance of remembering an entry when it comes back. It is the likeliest later choice for the setting below.

These references are from memory and are to be checked before the guide quotes them.

**A review can start whenever the reader likes.** The tab's **Review** button is never disabled. It opens the review
dialog on a start page with three choices:

| Choice | What it reviews |
|---|---|
| **Due today** | The entries due, with how many, as the first build does. Not offered when none are, or with **No schedule**. *Nothing due for review* is in its place. Named **Due now** until 2026-12-05, which the reader found unclear |
| **All entries** | Every entry that has a card, due or not, with how many |
| **Select entries** | A list of the entries, in the tab's two sections and chapter order, each with a checkbox and its status. **Start** reviews the ones checked. Named **Choose** until 2026-12-05, renamed because the interface says *select* for a UI action |

- **Every review takes the entries most due first**: those never reviewed first, then the longest overdue, then the
  soonest due. So what most needs a review comes first. An entry with nothing to ask, such as a passage without a
  question, is not counted and is not in the Select entries list.
- **Entries due on the same day are shuffled**, a new order for each review, decided with the reader 2026-12-06
  (`reviewOrder`). They kept the order they were made in before, so a batch of words saved together always came up in
  the same order, and the reader could lean on where a word fell in the run instead of recalling it. The order is
  fixed as the review starts, so **Back** and **Skip** find their cards.
- **Shuffle all the cards**, a checkbox at the left of the start page's footer, shuffles the whole review, so what is
  due does not count, decided with the reader 2026-12-06. Off at first. It is for every book and synced, kept in the
  plugin's settings (`recallShuffleAll`) though it is shown only here, since a reader who wants a shuffled review
  wants it in every book. In the footer it stays in sight however many saved sets there are, as the Fill in the blank
  checkbox there did.
- **The up and down arrows move between the start page's choices**, stopping at the ends, and Enter starts the one
  selected, decided 2026-12-05. The first is selected as the page opens, ringed in the accent so it shows before a key
  is pressed. Tab moves the selection too.
- **The Select entries list is drawn as the plugin's other lists you check are**, decided 2026-12-06: in their box,
  with their header, *Entries · 3 of 12* and **Select all**, **Clear** and **Invert** (`pickListHeader`), which stays
  at the top as the list scrolls, and a hairline between rows. It first had its own **Select all** and
  **Select none** as links above the list. **Start** is disabled until one is checked. **Back** returns to the start
  page without keeping what was checked.
- **An entry is cut at 100 characters in the Select entries list, and opened from it**, decided 2026-12-06. A passage
  took four or five lines, so the list showed three or four entries at a time. It is cut as the Recall list tab cuts
  it (`clip`), and each row has the tab's **Open entry** (the info icon), outside the row's checkbox target, which
  opens the entry view over the review with its whole text. **Go to** and **Find all** are left out, since nothing in
  the review leaves for the book. **Edit** and **Delete** are there, and after either the list is drawn again with
  what was checked, the name typed and where it was scrolled, and the keyboard back on the entry's info button. An
  entry deleted is dropped from the set being edited.
- **A passage's question is under it in the Select entries list**, decided 2026-12-06, or how many words it hides
  when it has none, cut at 100 characters, as the tab's row has it (`rowDetail`). Passages from one chapter can begin
  alike, and a passage card asks its question first. The passage stays first, as on the tab, so the same entry looks
  the same in both lists, and a passage with no question keeps the shape of the others.
- **Select entries remembers the entries last selected**, decided 2026-12-04. The list opens with them checked, so the
  same set can be reviewed again with one press of **Start**. An entry deleted since is left out, and one added since
  is not checked. They are kept for each book on each device, as the switch for showing entries in the book is, since
  they change every time the reader selects and a synced record would be rewritten as often.
- **Sets the reader saves**, decided 2026-12-04. A set the reader went to the trouble of naming is on every device.
  **Save as set** in the Select entries list names the entries checked, and the start page lists each saved set as a
  choice of its own, with how many entries it has. The Select entries list can rename a set, change its entries or
  delete it. Saved sets are kept with the book's recall list and synced, each set a record of kind `recallSet` in the
  device's recall file, as each entry is a record of kind `recall`, so two devices changing different sets do not
  overwrite each other. A set holds entry ids, so an entry deleted is dropped from it, and an entry added is not put
  in it. Built 2026-12-05:
  - **The sets are under a Saved sets heading, below the three choices**, decided with the reader 2026-12-06. The
    three are always there, so they keep their places, and a long list of sets does not push **Select entries** down.
    The sets were at first between **All entries** and **Select entries**, in the order they were made. The heading
    says what the rows are, and with no set saved, the line under it says how one is made.
  - **By name**, decided 2026-12-06, numbers in order, so *Set 2* comes before *Set 10*. Each counts its entries that
    can be reviewed now. One with none left is listed but cannot be started, so it can still be edited or deleted.
    The up and down arrows move only between the choices, the three and then the sets.
  - **A pencil and a trash beside each set**, as the plugin's other lists have (Recordings and mixes, the marks list),
    decided 2026-12-06. Each is named for the set for a screen reader. They replaced an **Edit** button with its name
    in words, decided 2026-12-05 rather than a set menu in the Select entries list. The pencil opens the set editor:
    the Select entries list with the set's entries checked and a **Name** above it, and **Back** and **Save**.
  - **The set editor has no Start**, decided 2026-12-06. It changes a set, and a set is started from the start page,
    where **Save** leaves the set selected so Enter starts it. **Start** there reviewed the entries checked without
    saving the set, which for a set just named lost the name.
  - **Save as set** in the Select entries list opens the same editor for a new set, keeping what is checked, with the
    name empty. A set needs a name no other set of the book has, ignoring case, and at least one entry.
  - **The trash asks first**, as deleting an entry does. The set's entries are kept. The set editor has no
    **Delete**, decided 2026-12-06, as a recording or mix is deleted from its list and not from inside it.
  - **Select entries has no line beside it**, decided 2026-12-06. *From a list of the book's entries* stood where the
    other choices have a count, and said again what its name says.
  - **Fill in the blank's checkbox is at the left of the start page's footer**, decided 2026-12-06. Under the choices,
    three or four saved sets pushed it below the bottom of the dialog, where a reader who did not scroll would not
    know it was there. The start page has no buttons in the footer, and the checkbox changes whichever choice is
    started.
- **Every answer counts**, whichever way the review started. An entry answered **Got it** before it is due still moves
  up a box. A review of everything is a review, and nothing the reader answers is thrown away.
- **Skip moves to the next card without an answer.** It is the rightmost button, after **Show answer**, and after
  **Easy** once the card is turned, decided 2026-12-05. On a phone it is below the answers, across both columns. Nothing is recorded, so the entry's box and when it is due do not change. It is how a reader
  practises without changing the schedule. The key S skips, decided 2026-12-05. **Before the card is turned it is
  named Next**, with the key N, decided the same day: nothing has been skipped yet, and with **Back** it reads as
  moving through the cards. Once turned, beside the answers, **Skip** says the card is not answered. N and S both
  press it on either side, so the key a reader is used to keeps working, and each name shows its own key.
- **Back goes to the card before**, its front again, decided 2026-12-05. It is the leftmost button, apart from those
  that move on, before **Show answer** and **Next** before the card is turned and before **Forgot** after. On a phone
  it is below the answers, beside **Skip**. The key B presses it. An answer given to that card is taken back, so it can be
  answered again. Nothing is saved until the review ends, so the answer taken back is only ever this review's. It is
  disabled on the first card.
- **The start page comes back at the end of a review**, with a line saying how many were answered, so the reader can go
  straight into another. The answers are saved then, and its counts include them.
- **End review**, a link beside how far through the review is, goes back to the start page before the last card,
  keeping what was answered. Added 2026-12-05. The dialog's × closes the review.
- **An entry answered Forgot is not shown again in the same review**, decided 2026-12-04, for now. It comes back the
  next day.
- **The kind of card takes its turn whatever the answer.** Showing the same kind again after **Forgot** until it is
  answered right was considered and deferred, 2026-12-05. **Forgot** already brings the entry back the next day.
- **Review this book's recall list** opens the same start page, and is offered whenever the book has an entry with a
  card.

### Choosing the cards and the choices

Decided 2026-12-05. The reader may not like a kind of card, or may want fewer for one entry. The settings are on a
**Recall list** settings page of their own, after Annotations and above Look-up (moved there 2026-12-07), for every
book, and shared with the reader's other devices (`recall-settings.ts`, `settings-recall.ts`).

- **Card types**, in two groups, each on or off. For a word or phrase, **Definition**, **Fill in the blank**, **Word
  from definition** and **Multiple choice**. For a passage, **Passage recall** and **Hidden words**, added 2026-12-05. At least one in
  each group stays on, its row saying why, as the progress indicator's modes do.
- **Each entry can use fewer**, in the editor's **Cards**: a checkbox for each kind the settings allow that the entry
  can make (**Fill in the blank** only when a sentence makes one, **Passage recall** only with a question, **Hidden
  words** only with words hidden), shown when there are two or more. The last one
  checked stays on. Saved as `cards` on the entry, the kinds chosen. **Absent means every kind the settings allow**, so
  a kind turned on later reaches an entry never narrowed. Kinds the settings have turned off, which the editor does not
  show, keep what the entry had, so turning one back on finds the entry's choice.
- **Multiple choice short of other definitions is shown disabled and unchecked** in the editor's **Cards**, decided
  with the reader 2026-12-06. The line under it says how many more it needs, as *Needs definition entries for 2 more
  words.* or *Needs a definition entry for 1 more word.* Its wrong answers are the book's other words with a
  definition, three of them (`choiceShortBy`). Left out, it read as missing. A line says the rule was considered, and
  the count says how far off it is. Unchecked, since checked and disabled read as on but locked, and its checkbox
  dimmed, as Obsidian draws a disabled one no differently.
- **An entry whose every kind is turned off has no card**, and is kept but not reviewed, as a passage with neither a
  question nor words hidden is.
- **The start page always offers all three choices**, **Due today**, **All entries** and **Select entries**, and every
  review starts on it, decided 2026-12-05. A **Review choices** setting, built the same day, turned each choice on or
  off, and with only one on, Review skipped the start page. The start page then also held **Fill in the blank can use
  sentences you may not have read yet**, which a reader with one choice on could reach only by ending a review, so the
  setting was removed. That checkbox was itself removed 2026-12-06 (see [Cards](#cards)). A value saved by it is left in `data.json` and not read, as other moved settings are, since
  deleting it could race between synced devices.
- **Stored as an on/off list**, `recallCards` in the synced settings, where a kind absent from the list is on. A kind of card added later, as **Multiple choice** and **Hidden words** were, is on for everyone who
  upgrades.
- **The card's next kind follows the filter.** The kinds take turns as before, among those left.

**Where each entry stands is shown in plain words, and its box is not named**, decided 2026-12-04. The box was shown
at first, as *Box 1*, and the reader found it meant little without knowing the system. How often an entry comes back
says the same thing in words.

- **On the card**, at the top, beside how far through the review is, a line each, *Last reviewed 2 days ago* over
  *Shown every 4 days*, or for an entry never answered, *Not reviewed yet* over *Shown daily*. A line each, decided
  2026-12-04, so a phone does not break the pair in the middle of a phrase. Worded without labels 2026-12-05, since a
  label and a colon read as a sentence broken in the middle. The frequency says what is to come, *Shown*, not
  *Reviewed*, which read as past and contradicted *Not reviewed yet*, decided the same day. The frequency is the gap
  of the box the entry is in. With **No schedule** it is left out.
- **On each row of the Recall list tab**, on a line of its own under the entry so it never wraps into the entry's text:
  *New*, *Due now*, *Due tomorrow* or *Due in 4 days*, in the accent once it is due.
- **In the Select entries list**, the tab's status, its last review and its review frequency, as the card's top line
  says them, then *Next card: Definition*, decided 2026-12-05. So the reader can select what is due or weak. They are
  one line that wraps on a narrow screen. The card's name was second and unlabeled until 2026-12-06: beside *Due now*,
  *Definition* read as something the entry had, not the card it shows next.

**The answers say what they do.** Each button has a name for how well the reader recalled the entry, and under it when
the entry comes back. They are **Forgot**, **Hard**, **Got it** and **Easy**, decided 2026-12-04 for now. They are
recorded as `again`, `hard`, `good` and `easy`, as now, so the history does not change.

- **Laid out as a choice of when to see the card again**, decided 2026-12-04. On a computer, the four buttons in a
  row, and under them a row of times labelled **Next review**, each under its button. On a phone, two and two, each
  time under its button, with **Next review** above them. A screen reader reads each button with its time, as *Got
  it, In 2 days*.
- **From Forgot on the left to Easy on the right**, as a scale from worst to best, as Anki, SuperMemo and the Spaced
  Repetition plugin order them. The keys 1 to 4 follow it, so a reader used to any of those finds them where their
  hands expect. **Got it** is the one in the accent color and focused, since it is the usual answer.
- **Show in context is under the card once it is turned**, as a quiet link, since it is about the card and not an
  answer to it. On a Choice card, once a meaning is picked. Only once turned, decided with the reader 2026-12-06, since
  on the front it gave most cards' answers away, the word marked for Fill in the blank and Word from definition, the
  passage for Passage recall and Hidden words. The reader grades their own answer, but a review only helps after
  trying to recall, and the link under the question made a look too easy. Decided 2026-12-05, in place of **Show in
  book**, which went to the book and so ended the review. The reader found it an exit. It opens a dialog over the card
  with the book's paragraph around the entry, its words in the accent, in the page's colors as the link preview's text
  is. The paragraph is read from its chapter as a document of its own (`entry-context.ts`), so it is found whichever
  chapter is on screen, and is cut about 600 characters each side of the words. Until it is read, and if it cannot be,
  the sentence saved with the entry is shown. Closing it goes back to the card. It had a **Go to book** button, which
  ended the review there. It was removed, 2026-12-05, so nothing in a review leaves it. | Answer | The box | Comes
  back after | |---|---|---| | **Forgot** | Back to the first | The first box's gap | | **Hard** | Stays | That box's
  gap | | **Got it** | Up one | The next box's gap | | **Easy** | Up two | The gap two boxes up | **Easy goes up two
  boxes**, where it went up one as **Good** did, so the four answers do four different things. Kept, decided
  2026-12-04 for now, rather than dropped. For a new entry **Forgot** and **Hard** still come back at the same time,
  as both leave it in the first box. The button says so. **The schedule is a setting**, **Review schedule** on the
  Recall list settings page, shared with the reader's other devices as the look-up sections are. It applies to every
  book. | Choice | What it does | |---|---| | **Spaced** (the default) | Gaps of 1, 2, 4, 8, 16, 32 and 64 days, one
  for each of seven boxes | | **Spaced, with my own gaps** | The reader types the gaps in days, such as `1, 3, 7, 14,
  30`. One box for each gap | | **No schedule** | Nothing is due. A review is of all entries or the ones selected. The
  answers are **Didn't know** and **Knew it**, recorded as `again` and `good` |
- **Changing it changes every entry at once**, with nothing to convert, since when an entry is due is worked out from
  its history and never stored (see [Review history](#review-history)). Turning **No schedule** off later finds each
  entry where its answers put it.
- **Each entry has a schedule of its own.** Its box, and so how often it comes back, follows its own answers. A
  review of what is due gathers the entries whose day has come, whichever boxes they are in.
- **Gaps are calendar days, and a day starts at 4 am**, decided 2026-12-04. An entry with a one-day gap is due from
  the start of the next day, whatever time it was answered, and one answered at 12:30 am counts as answered the
  evening before. The first build added the gap to the moment of the answer, so an entry answered at 9 pm was not due
  until 9 pm the next day, and a reader who reviewed a little later each day saw entries slip to the session after.
  The day is the device's own, in its time zone, so nothing more is stored or synced. Anki counts days the same way.
- **An entry in the last box stays there** on **Got it** or **Easy**, coming back after the last gap. The first build's
  boxes had no last one, so its gaps kept doubling. Seven boxes reach 64 days.
- **Own gaps are whole days, 1 or more**, at least one of them. A list that cannot be read keeps the last one that
  could, and the setting says why.

**The card is larger and uses the screen.**

- **On a computer**, a card in landscape, decided 2026-12-04. Up to about 900 pixels wide rather than 520, and two
  thirds as tall as it is wide, as an index card is, no taller than the window. Taking most of the window's height
  left a short card in a tall, mostly empty dialog.
- **A long card makes it taller**, decided with the reader 2026-12-06. The landscape height is the least it is. A card
  with more, as a Webster's definition, grows it up to the window's height, less the space kept above and below, and
  only then do its front and back scroll. A fixed height had the definitions scrolling in a box with the window's
  space unused below it.
- **On a phone**, the whole screen. A review is not closed by a tap outside, so it needs no book showing below it, as
  the entry view does.
- **The front sits in the middle of the space**, in large type. A word or phrase is about twice the body size. A
  question, a sentence or a definition is at least the size the book is read at. The answers stay at the bottom.
- **A long card scrolls**, between the top line and the answers, which stay where they are.
- **The front and the back scroll on their own**, decided 2026-12-05. Each is sized to what it holds. When they do
  not fit, a short part, as a word, is shown whole, and only the part too long for what is left scrolls. Two long
  parts take half each. **Show in context** stays under them. When the whole card scrolled as one, a long definition
  on a **Word from definition** card pushed the word on its back out of view. A first build that capped the back at
  three quarters of the card left a large word on a Definition card's front a few pixels short, scrolling.

### Cards

All from what the entry already holds, with no AI. Each is built.

| Card | Shown as | Front | Back | Offered when |
|---|---|---|---|---|
| **Meaning** | *Definition* | The entry | The checked senses and the reader's own definition | It is a word or phrase with either |
| **Reverse** | *Word from definition* | The checked senses and the reader's own definition | The entry | It is a word or phrase with either |
| **Blank** | *Fill in the blank* | A sentence the entry appears in, with its words replaced by a gap | The sentence whole, then the senses | One of the sentences it may use has the entry's words as at most about half of it |
| **Choice** | *Multiple choice* | The entry and four meanings, one of them right | Right or wrong, then the senses | It has a definition, and the book has at least three other entries with one |
| **Question** | *Passage recall* | The reader's question | The passage, then the reader's own text | It has a question, which only a passage is given |
| **Hidden words** | *Hidden words* | The passage with the words the reader selected as gaps | The passage whole, those words marked, then the reader's own text | It is a passage with words chosen to hide |
| **Answer** | *Question and answer* | The reader's question | The reader's answer | It is a question and answer made from scratch, with both |

- **The Blank card is the best of them.** It asks about the words in a sentence from the book, and it costs the
  reader nothing to make:

  > He remained ______ despite every plea.

  It needs enough of the sentence left to be a clue. If the entry is the whole sentence, the card is a gap and asks
  nothing, and if it is most of the sentence, the two or three words left are too few to suggest the answer. So a
  sentence is used when the entry's words are at most about half of its words.
- **Which sentence**, decided and built 2026-12-05 (`blank-sentences.ts`), changed with the reader 2026-12-06. **One
  card, Fill in the blank**, takes turns through the sentences it may use, one more each time it is answered. Skip does
  not move it on. They are, in this order:
  1. The sentence saved with the entry.
  2. Sentences the reader added. **This sentence**, with **Add**, is in the entry view, opened from Look-up's
     **Recall entry** button on the same word somewhere else in the book. The editor lists them, each with × to take
     it off.
  3. The other sentences the search found (see [Every place it appears](#every-place-it-appears)) **before the
     furthest of 1 and 2**, which the reader has passed. A word saved in chapter 1, with a sentence added from
     chapter 6, uses every sentence with the word up to chapter 6, and none after it. Only when the entry uses **Any
     sentence up to the furthest you chose**, below.
- **A setting, and each entry's own choice**, decided with the reader 2026-12-06. **Sentences for Fill in the blank**,
  on the Recall list settings page, is a dropdown of **Only sentences you chose** (1 and 2) and **Any sentence up to
  the furthest you chose** (1, 2 and 3), the second at first. It is for every book and synced, as Card types is, and
  shown while Fill in the blank is on, since a dropdown cannot be shown disabled. The editor has the same dropdown
  under the added sentences, with **Follow the vault setting** first, and a line under it that says what the setting
  is now, as a book's reading record has it. Following is the field's absence, so a later change to the setting
  reaches the entry. Either choice is kept as `blankFrom`. *You chose* covers the sentence the entry was saved from,
  chosen by selecting the word there, and the ones added with **Add**. **Furthest** is the place in the book, not the
  order in which they were added. A toggle, **Earlier sentences from the book**, came first the same day, and
  *earlier* did not say earlier than what. A dropdown names both choices, and **Follow the vault setting** shows which
  entries follow it.
- **No choice on the review's start page**, decided with the reader 2026-12-06. **Fill in the blank can use sentences
  you may not have read yet**, a checkbox there for each book, let the search's sentences come from anywhere in the
  book. Where a card's sentences came from was hard to follow. The reader picked some and the search found others,
  and how far it reached was set on a page about starting a review. Now every sentence on a card is one the reader
  picked or one before the furthest of them, which they have read. A value it saved in the book's `recallSettings`
  record is left there and not read.
- **Why not how far the reader has read.** Orbis does not keep the furthest point reached, and the current place
  jumps with searches and links. Keeping, for each entry, the sentences that were on screen was considered: it would
  count pages reached through search results, and miss an entry added near the start of a book read well past it.
  It may come later if the sources above prove too few. The furthest sentence the reader picked stands in for it, for
  each entry.
- **Until the book has been searched** for the entry, only the sentences in 1 and 2 are used. Each place the search
  finds keeps the words found as well as its sentence, from matching rules 3, so results made under rules 2 are
  searched for again.
- **This sentence is offered** for a word or phrase with **Fill in the blank** on, at a place that is not where it was
  saved, in a sentence it does not have yet, where the words are at most about half of it. It is offered before or
  after the sentences the entry has, decided with the reader 2026-12-06. A later one moves the furthest point on, and
  an earlier one is how a reader who picks every sentence adds it. The sentence is quoted as Saved from's is. Its
  button is **Add**, decided with the reader 2026-12-06, since the heading above says what is added. It was *Add this
  sentence*, which is still its name for a screen reader, since a screen reader hears the button without the heading.
  Once added, **Added** takes the button's place, in the accent color, decided with the reader the same day. *Added.
  Fill in the blank can use it.* stood there before, in the sentence's own color, and read as more of the sentence.
  What the sentence is for is in the guide.
- **The editor lists the added sentences under Saved from**, decided with the reader 2026-12-06, quoted as its
  sentence is, since they are the book's sentences too. Above **Cards**, under **Your definition**, they read as more
  of the definition. The section is shown for every word or phrase whose card the settings allow, decided the same
  day. With none added, a line says how to add one, and **Sentences for Fill in the blank** is under the list. They
  are in the order they are in the book, each chapter named once above its own sentences, as Saved from names its
  chapter, decided with the reader 2026-12-06. Only Saved from named a chapter before. The chapter is the contents
  entry when the sentence's section is laid out, and otherwise the section's chapter, as book search heads a result.
- **The gap hides the words as they are in that sentence**, not the entry's text. An entry changed to *to run out of*
  from a selection of *ran out of* hides *ran out of* in the sentence saved with it. In another sentence, it hides
  the words the search found there, so *ran* for an entry *run*.
- **Show in context** shows the paragraph around the sentence on the card.
- **Choice**, decided and built 2026-12-05 (`choice.ts`). Its three wrong meanings are other entries' first
  definitions, or the first line of the reader's own, from the same book, of the same part of speech where there are
  enough, each with its own entry's words taken out, as a Reverse card's front has. No two read the same. Borrowing
  from other books waits for the design across books. The order is the same each time the card is drawn, and changes
  after each Choice card the entry answers. The reader selects one, and Orbis marks it right or wrong, the right one
  in green and a wrong pick in red, with a line saying which. Then the definitions and the four answers, as on any
  card. **Got it** is in the accent and focused after a right pick, and **Forgot** after a wrong one. The keys 1 to 4
  pick, then answer. Its front has **Skip** and no **Show answer**, since a pick turns it. If its meanings read too
  alike to make four, it is a **Meaning** card that time.
- **Hidden words**, decided and built 2026-12-05 (`hidden-words.ts`). A second card for a passage, after **Passage
  recall**. In the editor, under the passage, **Words to hide** shows its words, and a tap hides or shows one. From
  the keyboard the words are one Tab stop, the arrow keys move between them, and Space or Enter hides or shows one.
  The punctuation around a hidden word stays shown, and words hidden side by side are one gap. Kept as the words'
  places in the passage, its text split at spaces, so changing the passage's text clears them, and the editor says
  so. A passage with words hidden and no question is reviewed, and its row in the Recall list tab says how many words
  are hidden. The entry view marks them in the passage. It is the Spaced Repetition plugin's `==hidden words==`.
- Each review picks one card for an entry, in turn, from the cards it can make.
- Every card has **Show in context** once it is turned, which shows the book's paragraph around the entry over the card.
- **From the keyboard**, Space turns the card, 1 to 4 answer, N or S moves on, and B goes back. On a computer, each button shows its key
  after its name, decided 2026-12-05. A phone has no keys, so it shows none. No other keys, decided the same day. A
  screen reader announces the front, the back and the answer, and each button's key from its `aria-keyshortcuts`.
  See [Accessibility](accessibility.md) and [Reading with the keyboard](keyboard.md).

---

## The Spaced Repetition format

**Orbis stores the recall list and reviews it. The Spaced Repetition plugin's format is for export**, for readers who
review there. **Export recall list** copies entries out to a note. It never reads the plugin's reviews back. Built
2026-12-07, decided with the reader that day. The cards are `src/recall/sr-export.ts` and the dialog is
`RecallExportModal.ts`.

The plugin's card formats were checked against its documentation on 2026-11-30 and 2026-12-07. Each entry writes the
cards it takes turns with (`cardsFor`), under the settings and its own choice:

| Card | Written as |
|---|---|
| **Definition** | The entry, a line holding only `?`, then its definitions |
| **Word from definition** | Its definitions with the entry's words taken out (`withoutEntry`), `?`, then the entry |
| **Fill in the blank** | Each sentence the reader chose, the saved one and those added, with the words in `==` and `==` |
| **Passage recall** | The question, `?`, then the passage |
| **Hidden words** | The passage with each run of hidden words in `==` and `==` |
| **Question and answer** | The question, `?`, then the answer |
| **Multiple choice** | The entry and its four meanings numbered, `?`, then the right meaning |

- **Two one-way cards, not the plugin's two-way `??`.** A two-way card would show the definitions with the word in
  them, which Word from definition hides.
- **Definitions keep their dictionary's name**, so a definition is never shown without its source (see
  [Look-up](look-up.md#where-attribution-goes-and-where-it-does-not)). The name follows its senses, as
  `— *WordNet 2025*`, where the entry view puts it above them. On a card the answer comes first, and a name after it
  reads as a citation. The dash keeps it from reading as one more sense. The reader's own definition comes last, with
  no name. Decided with the reader 2026-12-07.
- **Fill in the blank uses only the sentences the reader chose**, not the book's search, whatever the entry's
  **Sentences for Fill in the blank** says. A card written once is not written again, so one taken from the search
  would be fixed at whatever the search had found by then. A sentence with the words in it twice is written with each as
  `___`, `?`, then the words. As a cloze, the plugin would make a card for each gap and show the others, which would
  give the answer away.
- **Hidden words is one card for each run** in the plugin, where Orbis hides them all at once.
- **Nothing in an entry can change how the plugin reads the note.** A blank line ends a card there, so blank lines are
  dropped. `::` and `==` would start a card or a gap, a line of only `?` or `??` would split one, and a `#` at the
  start of a line would make a heading or a tag. Each is broken with a zero-width space or escaped.
- **Every card in a review has one in the note**, so no entry is left out by the export. The plugin has no Multiple
  choice, so it is a one-way card. The reader thinks of the answer and turns the card. Its meanings are those the
  card's first review in Orbis shows (`choiceOptions`), fixed when the note is written. Decided with the reader
  2026-12-07, after the dialog had counted such entries as left out, which took a line of explanation. Text the
  plugin does not read as a card was not an option, since the entry would look exported but never come up.
- **An entry with no card even in Orbis**, such as a passage with no question and no hidden words, is not written or
  counted. Nothing about it can be reviewed, in Orbis or the plugin.

**A deck for each book.** The plugin puts cards in a deck by tag, `#flashcards` unless the reader changed it there. The
note starts with the tag from the Recall list settings' **Deck tag** and the book under it, as
`#flashcards/the-book-title`, then a line linking the book. A tag covers every card after it, so the cards each
export adds are in the deck too. The plugin's own tag setting is not read, as it is another plugin's data.

**The export only adds.** The plugin writes its schedule into the file, as a comment such as
`<!--SR:!2026-12-14,12,250-->` after each card it has reviewed. Rewriting a card the plugin has reviewed would lose
that. So an export appends the entries it has not written before and never changes a card already there.

- **Which entries have been written is `exportedAt` on the entry**, in the book's recall files, so it syncs with the
  entry. Not a marker in the note, since a marker could show on the card.
- **A note that is not there gets every entry**, so deleting it starts again. A note that is there gets the entries
  without `exportedAt`.
- **An entry edited after it was exported is not changed in the note.** The reader edits the card there.
- **The dialog says what it will do, in one line**, as *6 entries* into a new note, *4 of 6 entries* when a chapter is
  cleared, or *2 new entries, added to the note* when the note is there. **Export** is disabled when there is nothing to
  add. Why some are left out, the format and the schedule are in the guide, not the dialog, decided with the reader
  2026-12-07. Four lines of explanation above the fields was too much to read each time.

**Two schedules for the same entries would confuse.** A reader who reviews in the plugin reviews there. The guide says
so, and Orbis's own review does not count the plugin's reviews.

**The dialog** is like **Save as PDF** without its Font row. **Save to** has the folder and the note's name, *Book
title recall list* at first. **Chapters** lists the chapters the entries were saved in, when there are two or more.
There is no **Export…** out of the vault, since there is no note there to add cards to and the plugin reads only the
vault. Whether the plugin is turned on is not said. The note is written either way, and asking would take Obsidian's
list of plugins, which is not public API.

---

## One switch for the whole recall list

**The recall list is off until the reader turns it on**, decided with the reader 2026-12-08. It adds a Navigator tab,
buttons on the marks bar, Look-up and Note View, six commands, a settings page, a reading data section and a search
in the background, which is a good deal for a reader who does not want it. One switch, `recallEnabled`, synced as
the Library's is, turns it on from **Setup** (**Enable**, nothing asked first) or from the first row of the Recall
list settings page.

- **Off, nothing of it shows.** The tab is not in the Navigator's strip (`ReaderPanels.syncRecallTab`), and a stored
  or asked-for Recall list tab opens Annotations instead. No **Recall** button on the marks bar, the phone's drawer
  or Note View (`AnnotationHost.recallOn`), none in Look-up (`RecallAccess.enabled`), no recall command
  (each `checkCallback`, since a command cannot be removed once added), no **Export recall list…** in the ⋯ menu,
  no section or count in the reading data, and no entries drawn in the book, whatever **Show recall entries** says.
  The Recall list settings page shows only its switch, and Reading behavior hides **Show recall entries**.
- **Off, nothing runs** that is the recall list's own. The book's list is not read and the background search does not
  start (`RecallController.enabled`). Turned off with a book open, the search stops, the entries drawn go and an
  entry view closes (`setEnabled`). Turned on, the list is read and searched for as when a book opens.
- **Off, the files are still kept whole.** Recall files move and go to the trash with their book, and another
  device's file is merged when it arrives (`orbis-file-watch.ts`). Each acts only on files that exist, so they cost
  a reader who never made an entry nothing, and turning the list on again finds every entry as it was.
- **Changed anywhere, every open book follows** (`applyRecallEnabled`), whether from the settings row, Setup, another
  device or an edit outside Obsidian, as the Library's switch is followed.
- **Shown only while on**, rather than shown and inert, as on the Library page. Settings for a feature that is not
  running are questions with no consequences.

---

## Settings

| Setting | Where | Default | Synced |
|---|---|---|---|
| Enable the recall list | Recall list settings, first, and **Setup** | Off | Yes |
| Show recall entries in the book | The Recall list tab, the command, and Reading behavior's settings | Off | No |
| Card types | Recall list settings | **Definition**, **Fill in the blank**, **Word from definition**, **Multiple choice**, **Passage recall** and **Hidden words** all on | Yes |
| Sentences for Fill in the blank | Recall list settings, shown while Fill in the blank is on. Each entry's editor can change it for that entry | **Any sentence up to the furthest you chose** | Yes |
| Shuffle all the cards | The review's start page, for every book | Off | Yes |
| Default folder for recall list notes | Recall list settings, and **Save to** in the export's dialog for one export | **Same folder as the book** | Yes |
| Deck tag | Recall list settings | `#flashcards` | Yes |
| Review schedule (proposed) | Recall list settings | **Spaced**, gaps of 1, 2, 4, 8, 16, 32 and 64 days | Yes |

No setting is kept for each book now. The book's `recallSettings` record held where **Fill in the blank** took its
sentences from until 2026-12-06 (see [Cards](#cards)), and adding automatically is not offered (see
[Not adding automatically](#not-adding-automatically)).

**Review schedule** is proposed (see [Reviewing when the reader likes](#reviewing-when-the-reader-likes)), a reader
having asked for a choice of gaps and for none, and held back for now, 2026-12-05.

---

## Commands

Every command is offered only while the recall list is turned on (see
[One switch for the whole recall list](#one-switch-for-the-whole-recall-list)).

| Command | When it is offered |
|---|---|
| **New recall entry** | A book is open. It opens the new-entry editor at the page the reader is on |
| **Add or edit recall entry for selection** | A book is open. With nothing selected, it says to select a passage first, as the other selection commands do |
| **Open Recall list tab** | A book is open |
| **Toggle recall entries in the book** | A book is open |
| **Review this book's recall list** | A book is open and has an entry with a card. It opens the review's start page |
| **Export recall list** | A book is open and has entries. Also in the reader's ⋯ menu, grayed without entries |

---

## Not in this design

- **Orbis finding hard words by itself**, as Kindle's Word Wise does. It needs word-frequency data.
- **AI** to write definitions or questions.
- **Reading the Spaced Repetition plugin's reviews back**, and importing from it or from Anki.
- **Finding any selection elsewhere in the book from Look-up.** It is on the [Roadmap](roadmap.md). The search here
  covers only entries.
- **The pronunciation glossary.** It stays its own list, and its button stays beside the new one.
- **Books without text**, such as CBZ comics. They have no Look-up, and so no recall list.

---

## Decisions

| Decision | Proposed | Why, and the alternatives |
|---|---|---|
| The name | **Recall list**, chosen; one item is an **entry** | It names the purpose, so a word, phrase, name or passage all fit. *Terms* and *Vocabulary* are too narrow. *Glossary* is taken by the pronunciation glossary |
| Separate from annotations | Yes | One annotation per text would block a word inside a marked passage |
| Saving | One press saves; editing after | Nothing lost on a trip to the browser |
| Where stored | Files of its own per book, beside the `.orbis`, one per device and one rebuilt from them, through Book annotation sync's way of carrying changes | Released versions cannot delete it, nothing else is rewritten, and it moves with the book with no setup. Vault-wide would need Multi-device sync turned on. One file per entry would cost files and make sync no finer |
| Add automatically | Not offered, decided 2026-12-02. Every entry is added by the reader | It was the only reason for a New state and a keep-or-discard step, adding is already one press, and it risked filling the list with noise. The settings record stays in the format |
| Words and passages | A passage is more than five words, or more than one word ending as a sentence does, decided when the entry is made and stored | A sentence is recalled with a question, not defined. Stored, so a later change to the rule cannot change what an entry is |
| Matching | Dictionary form; else the words, ignoring capitals and a final *'s*; a passage by place | Each is the natural "same" for what was selected. Dropping *'s* agrees with the search, which finds *Pip's* for *Pip* |
| The same thing again | Opens the entry, which keeps only the sentence saved with it | The other places come from the search of the book |
| Every place an entry appears | Found once, in one pass in the background, and kept in an index file per device that every device reads | The book does not change. It gives the count, the first place and more Blank cards at once, and keeps review free of spoilers |
| The index files | One per device, no combined file, no copying between them | Any copy is right, so there is nothing to decide. A combined file or full copies would duplicate the largest data |
| What identifies the book file | Its SHA-256 hash, made from the bytes the reader already loaded for a book with a recall list, or, when a book gets its first entry, from the file foliate still holds | The same on every device and different after any change. `crypto.subtle` has it and Orbis already uses it. MD5 would need code of its own |
| A passage's card | The reader's **Question**; without one, not reviewed | A passage is not its own prompt |
| Senses kept | The checked ones; all checked at first | Keeps the recall files small without losing anything before the reader chooses |
| The Blank card | One card that takes turns through the saved sentence, the ones the reader added, and the search's sentences before the furthest of those, decided 2026-12-05 and 2026-12-06. **Sentences for Fill in the blank** in the settings, and each entry's editor, can leave out the search's. Each has the entry's words as at most about half of it | Enough of the sentence left to be a clue, and nothing given away. How far the reader has read is not kept, and the sentences seen on screen would count search results. A checkbox on the start page for sentences from anywhere was hard to follow |
| Review history | Per device, added up; the schedule worked out, never stored | No conflicts, and the method can change without a migration |
| Saving reviews | At the end of a review | One write per review, not one per card |
| A deleted entry's reviews | Left out by the rebuild at once, and dropped by each device from its own record when it next saves | A device writes only its own record, so none can remove another's |
| Method | Boxes first | Simple; Anki's method or FSRS later |
| Choosing entries to review | The entries last selected are remembered, for each book on each device, decided 2026-12-04. Sets the reader names and saves are synced as a record each, decided the same day, and edited from a pencil beside each under **Saved sets** on the start page, decided 2026-12-05 and 2026-12-06 | Choosing the same entries again each time was a chore. One synced record for the last choice would be rewritten every time |
| When an entry is due | On the day its gap ends, with days starting at 4 am in the device's time zone, decided 2026-12-04 | The first build counted 24 hours from the answer, so entries slipped to the next session for a reader who reviewed a little later each day |
| Reviewing when the reader likes | Proposed 2026-12-04, its names and the start page coming back decided the same day. Due now, all entries, or selected ones, with **Skip**, every answer counting, where each entry stands shown in words, with its box not named, answers named **Forgot**, **Hard**, **Got it** and **Easy**, and a **Review schedule** setting with own gaps or none | The first build reviewed only what was due, and a reader new to spaced review found the answers' names unclear |
| Finding and reviewing | A sixth Navigator tab, always shown, for the open book, and a view across books | The strip of icons has room for one more. Vertical tabs wait for a seventh or eighth tab |
| Entries in the text | Shown when the reader turns them on, decided 2026-12-03. Dotted words, a margin bar for a passage, and marks keep the tap | Not shown, for marks to own the overlay, was the first decision. A switch shared with the note icons, a triple underline, and dots on passages were considered |
| Viewing and editing an entry | A read-only view with **Go to**, **Find all**, **Edit** and **Delete**, which closes on a click outside, and an editor with **Save** and **Cancel** and nothing that leaves, decided 2026-12-03 | As notes have it. Go to and Find all in the editor lost what was typed, then saved it without a word. One dialog that saved on closing, with **Done**, was considered |
| Entries made from scratch | A word or phrase, or a question and answer, made at the page the reader is on, from **New entry** or a command, decided 2026-12-05 | Entries had to start from selected words, and a reader may want to remember what the book prompted rather than its words. With no place at all, an entry could not be listed by chapter or shown in context |
| Hidden-words card | A second card for a passage, the words tapped one at a time in the editor, decided 2026-12-05 | The Question field gave passages a card first |
| Choice card | Wrong meanings from the same book, offered with three other entries defined, then the four answers, decided 2026-12-05 | Marking it right or wrong alone, as first proposed, would lose how well the reader knew it |
| The same kind of card after Forgot | Deferred, 2026-12-05 | Forgot already brings the entry back the next day, and it would be one more setting |
| The sentences setting's label | **Sentences for Fill in the blank**, a dropdown of **Only sentences you chose** and **Any sentence up to the furthest you chose**, with **Follow the vault setting** first in the editor, decided 2026-12-06. It replaced the start page's **Fill in the blank can use sentences you may not have read yet**, decided 2026-12-05, and a toggle, **Earlier sentences from the book**, tried the same day | A dropdown names both choices. *Earlier* did not say earlier than what. **Fill in the blank uses sentences from anywhere in the book** read as a fact whether checked or not, and "anywhere" meant something only to a reader who knew how the cards are made |
| Spaced Repetition | An export that only adds | The plugin keeps its schedule in the file |
| A deleted book | Its recall list goes with it | As its annotations do; the export keeps a copy |

---

## Open questions

These came up in review on 2026-12-01. Three others from that review were decided the same day and are in the
design: how a deleted entry's reviews go, whether a possessive matches, and whether a passage stays a passage. Two
more were decided 2026-12-05: what a Choice card needs, and which sentences a Blank card may use, in place of a
reading position (see [Cards](#cards)).

None now. Where the export's bookkeeping is kept, the last, was decided 2026-12-07: `exportedAt` on the entry (see
[The Spaced Repetition format](#the-spaced-repetition-format)).

---

## What changes elsewhere

- [Look-up](look-up.md) gains the action row's new button.
- [Book annotation sync](book-annotation-sync.md) gains a rebuild that can build `<book>.recall.json` from the recall
  files as it builds the `.orbis` from the marks files, and the `recall`, `recallSettings`, `recallReviews` and
  `recallSet` record kinds.
- [Reading Progress & Sync](reading-progress-system.md) adds the three new files to the file layout.
- `SIDECAR_SUFFIX` in `src/sidecar-names.ts` gains the three new names, so the files move, are renamed and are
  deleted with the book.
- The Navigator gains a sixth tab (`panel-utils.ts`, `panel-tab-icons.ts`, `ReaderPanels.ts`).
- [Orbis Data View](orbis-data-view.md) needs a decision on whether the book's data view shows the recall list, now
  that it is not in the `.orbis`.
- [Annotations](annotations.md) gains a line saying entries are not annotations, and why, and the **Recall** button
  on the highlight's tap bar and in Note View.
- [Palette Commands](palette-commands.md) adds the new commands.
- [Terminology](terminology.md) and the [Glossary](glossary.md) add **recall list** and **entry**.
- The user guide gains a new page for the recall list, and changes to Look-up, the Navigator's tabs in Reading a
  Book, the command reference and the settings reference. The page, [Recall List](../guide/recall-list.md), was written
  2026-12-05, with links to it from those pages, Marks and Notes and the guide's contents.
- The test plans gain a new page, and changes to Look-up's.
- The [Roadmap](roadmap.md) gains an entry for this work.
- The CHANGELOG gets an entry.

---

## To check while building

1. What the versions already released do with the recall files. They do not know the names, so renaming or moving a
   book in one of them leaves its recall files behind under the old name, and the list seems to vanish. Deleting a
   book in one leaves them as orphans. Nothing is deleted, but the release notes should say so, and a later version
   might find files left behind and offer to reattach them.
2. Whether the Look-up dialog survives a trip to the browser and back, on iOS and Android. Saving at once makes this
   matter less, but the dialog's own state (the **Recall entry** button) depends on it.
3. The size of a typical entry with its senses, Webster's especially, of a `<book>.recall.json` with 300 entries and
   a year of reviews, and of an index file for a book with 300 entries.
4. Whether the sentence can always be found, for a selection in a footnote, a table or a heading, or one across a
   chapter's end.
5. How "about half the sentence" reads in practice, against real books, and whether a word count is the right
   measure for languages without spaces.
6. In a vault with the Spaced Repetition plugin, whether a deck tag in a note's properties works or has to be in the
   text, and how Markdown in notes shows on a card.
7. The merge rule for two entries for one thing, made on two devices while apart.
8. If FSRS is chosen, the library's license and size, under the policy in
   [Dependency Security](dependency-security.md).
9. How long the one pass for every place an entry appears takes on a large book on a phone, and that it never holds
   up turning a page. The location index once held the main thread for a minute on a large book (see the
   [Roadmap](roadmap.md#ongoing)).
10. How much space index files from devices no longer used take in practice, and whether that ever needs a clean-up.
11. How long hashing the largest books takes on a phone, and whether a device needs to keep the hash with the file's
    size and modified time (see [The index files](#the-index-files)).
12. How the passage's bar looks beside a book's own left rule on block quotes, and beside the ‹ page arrow at a margin
    of 0, and that it keeps up with a page turn on a phone.
13. Whether a tap on the page already does something on a phone that a passage's text would now take over, across a
    whole paragraph.
14. How the dots read for a common word found hundreds of times, and against a mark drawn as an underline.
