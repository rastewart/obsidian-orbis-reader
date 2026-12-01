# Recall list

← [Design Docs](README.md) · [Look-up](look-up.md)

**This is a draft for discussion.** Nothing in it is agreed or built except the name. Its status is in the
[Roadmap](roadmap.md).

A reader who looks something up can keep it. One press in the Look-up dialog adds it to the book's **recall list**:
the words selected, the sentence they are in, where in the book they are, the dictionary senses found, and room for
the reader's own question and notes. The entries become flashcards and quizzes, for one book or for every book. The
recall list is a feature of its own, beside marks and notes, not a kind of annotation.

---

## Why

*As a reader, I want to keep what I look up, with where I met it and what it means, so that I can remember it.*

- **Look-up is where not knowing happens.** The reader has just selected the words and seen what the dictionaries
  say. Keeping them at that moment costs one press. Keeping them later means finding the place again.
- **The book supplies what a flashcard needs.** The sentence a word was met in is the best prompt for it, and Orbis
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

The interface and the guide say **entry** wherever they need one item, as in the editor's title **Edit entry**,
*Delete this entry?* and *12 entries due*. *Term* and *word* would be wrong for half of what the list holds. A guide
sentence about what a reader selects says "a word, phrase or passage", as the Look-up page already says "a word or
phrase".

**A passage is an entry longer than any dictionary headword**, which Look-up already knows as `maxDictionaryWords`.
Anything up to that length is a word or phrase. The difference matters in three places: how an entry is matched
(see [One entry for one thing in a book](#one-entry-for-one-thing-in-a-book)), which cards it can make (see
[Reviewing](#reviewing)), and that only the reader can write a passage's question (see
[The entry editor](#the-entry-editor)).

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
- the book's `.orbis` as the store, and [Book annotation sync](book-annotation-sync.md) to carry changes between
  devices.

**An entry does not show in the book's text.** Drawing it would share foliate's overlay with marks, and words marked
twice in two ways would be hard to read. A later version could add a quiet underline if readers ask for one.

---

## Adding an entry

### From Look-up

The Look-up dialog's action row gains an **Add to recall list** button beside **Speak** and **Pronunciation**. It
works as **Pronunciation** does. It is tinted when the book already has the entry, and then it opens the entry
instead of adding it.

**One press saves, and editing comes after.** Pressing the button saves the entry at once and changes the button to
**Edit entry**. Choosing senses and writing a question or notes happen in the entry editor, opened from that button
or from the recall list. Two reasons:

- On a phone, a web destination sends the reader to the browser. An entry that was only a draft inside the Look-up
  dialog could be lost on the way back, if the dialog or Obsidian did not survive the switch. Once saved, nothing is
  lost.
- Adding automatically becomes the same thing as the press, done for the reader (see [Automatically](#automatically)).

One press saves:

- **The words as selected**, and the **dictionary form** that answered, when a dictionary did. `lookupCandidates`
  already turns *running* into *run*. `DictionaryResult` does not say which candidate matched today, so it gains
  that.
- **The sentence.** The sentence that holds the selection, found as Select sentence and listening find sentences
  (`getReadingUnits`). A selection that spans sentences, as a passage often does, keeps all of them.
- **The location**, as a note stores it: the CFI range, the chapter, the location and the page.
- **The senses found**, copied with the name of the dictionary each came from. A copy, because the dictionaries are
  downloaded on each device, and an entry saved on a device that has them must still show its meaning on one that
  does not. Keeping the dictionary's name also gives WordNet the attribution its CC BY 4.0 license asks for. See
  [Look-up](look-up.md#where-attribution-goes-and-where-it-does-not).
- **The date.**

The command **Add selection to recall list** does the same from the keyboard, without opening the dialog. It asks the
dictionaries itself, as the dialog does.

### The entry editor

A dialog made with `createOrbisPopup`, as the note editor is:

| Part | What it does |
|---|---|
| **Entry** | The words on the card. It starts as the dictionary form, or as the selection when no dictionary answered. The reader can change it, for example to *to run out of* from *ran out of* |
| **Question** | Optional. A question the entry answers, such as *What ended the Thirty Years' War?* For a passage, it is what makes a card possible |
| **Where you met it** | Each sentence the entry was saved from, with a link that goes to it in the book. Read-only, since it is the book's text |
| **Meaning** | Each sense saved, grouped by dictionary, each with a checkbox. The senses checked are the ones on the cards. Absent when no dictionary answered |
| **Notes** | The reader's own text, as Markdown. For what a translation site said, a pasted web result, who a character is, or a mnemonic |
| **Delete** | Deletes the entry, with its review history |

**A passage needs a question.** A word asks itself. The card shows *obdurate*, and the reader recalls what it means.
A passage asks nothing. Its front and its back would both be the passage, and that tests nothing. The **Question**
field is how the reader turns a passage into something to recall, as the Spaced Repetition plugin's
`question::answer` does. A passage without a question is kept, listed with a prompt to add one, and not reviewed.

**Only the senses checked are kept.** All of them are checked when an entry is saved, so nothing is lost before the
reader chooses. An unchecked sense is dropped when the editor is saved, and the editor offers it again from the
dictionaries when this device has them. WordNet often has five or more senses for a word, and Webster's entries can
be long. Keeping them all in the `.orbis` would make it large for nothing.

### Automatically

A Look-up setting, **Add to recall list automatically**, off by default, adds an entry on every look-up that a
dictionary answers, as if the reader had pressed the button.

**Only when a dictionary answers**, because Look-up is used for much that nobody means to remember: checking a
character's name in the vault, a web search on a place, a long passage selected for a vault search, or fixing a
pronunciation. Adding all of those would fill the list with noise, and reviewing noise teaches a reader to ignore
the list. An answer from a dictionary is a good sign that the reader wanted a meaning. Names, facts, passages and
phrases the dictionaries do not have are added only by the reader's press.

The alternative, every look-up added and the reader discarding what they did not want, moves the work from adding
to sorting. That is the worse trade.

- **New until kept.** An entry added automatically is **new**. The list shows new entries first, and the first
  review of each asks the reader to keep it or discard it. Discarding deletes it. An entry the reader adds is kept
  from the start.
- **Looking the same word up again adds no second entry.** See
  [One entry for one thing in a book](#one-entry-for-one-thing-in-a-book).

Orbis finding hard words in a book by itself, as Kindle's Word Wise does, is a different feature. It needs
word-frequency data, and it is not in this design.

---

## One entry for one thing in a book

Matching does two things. Adding something the book's list already has adds the new sentence to the existing entry
rather than making a second. And the Look-up button can show, tinted, that it is already there.

**What counts as the same depends on what was selected:**

| Selected | Matches an entry with | Example |
|---|---|---|
| A word or phrase a dictionary knows | The same dictionary form | *running* and *runs* match *run*; *mercies* matches *mercy* |
| A word, phrase or name no dictionary knows | The same words, ignoring capitals, extra spaces and quotation marks around them | *Miss Havisham* matches *miss havisham*, but *Miss Havisham's* does not |
| A passage | An overlapping place in the book | Two selections of one passage, a few words apart at either end, are one entry |

- Look-up's stemmer is simple. It handles plurals and *-ing*, *-ed* and *-ly*, not irregular forms, so *ran* is a
  separate entry from *run*. The reader can merge them by hand later if that is worth building.
- A passage is matched by place because a reader is unlikely to select exactly the same words twice, while two
  selections of one passage cover the same spot.
- **A matched entry gains a sentence**, up to five. More sentences make better fill-in-the-blank cards, and the entry
  stays one thing to remember. For a passage, the place is the sentence, so a match adds nothing and opens the entry.

**An entry has an id, minted when it is made, and its words are not it.** The reader can change an entry's words, and
words can contain characters a file name cannot. This follows the pronunciation glossary (see
[Multi-device sync](multi-device-sync.md#sync-owns-the-glossary)).

**Two devices adding the same thing while apart make two entries.** Each minted its own id, so the merge keeps both,
as it keeps two glossary entries for one word. Unlike the glossary, two entries for one thing do not make anything
behave differently on two devices, so they can be combined rather than one thrown away. The rule to settle while
building is that the entry made first stays and takes the other's sentences, checked senses, question and notes, and
the other is deleted. The rule must give the same answer on every device without either asking the other, as
`sync/glossary.ts` does.

**The same word in another book is another entry.** It has its own sentences and its own history. The Look-up dialog
can say *Also in the recall list of* and name the other book.

---

## What an entry holds

```ts
interface RecallEntry {
  id: string;
  /** The words on the card: the dictionary form, the selection, or what the reader typed. */
  text: string;
  /** The dictionary form that answered, lower-cased. Absent when no dictionary answered. */
  headword?: string;
  /** The reader's question, for an entry that does not ask itself, such as a passage. */
  question?: string;
  /** Where the reader met it, in the order they did. At least one, at most five. */
  occurrences: RecallOccurrence[];
  /** The senses the reader kept, copied from the dictionaries. */
  senses: RecallSense[];
  /** The reader's own text, as Markdown. */
  notes?: string;
  /** `new` only for an entry added automatically and not yet kept. */
  state: 'new' | 'kept';
  createdAt: number;
}

interface RecallOccurrence {
  cfiRange: string;
  /** The words as selected. */
  selectedText: string;
  /** The sentence or sentences holding them. */
  sentence: string;
  chapter?: string;
  chapterHref?: string;
  loc?: number;
  page?: string;
  createdAt: number;
}

interface RecallSense {
  /** `DictionarySource.id`: `webster` or `wordnet`. */
  dictionary: string;
  pos?: string;
  text: string;
  examples?: string[];
}
```

Whether an entry is a passage is worked out from its first occurrence's words, not stored.

**An entry with nothing to ask is kept but not reviewed**, such as a passage without a question, or a name with no
senses and no notes. The list shows it with a prompt to add what it lacks.

---

## Where the recall list is stored

**In the book's `.orbis`, as a `recallList` list** beside `highlights`, `notes` and `bookmarks`.

**Changes travel as Book annotation sync carries annotations.** An entry added, edited or deleted is a record of a
new kind, `recall`, in this device's file for the book (`<book>.marks.<deviceId>.json`), and the rebuild puts
`recallList` into the `.orbis`. A reader needs no setup for it, as for annotations.

**Per book, not one list for the vault**, for three reasons:

- An entry is met in a book, and its sentences are places in that book.
- It moves, is renamed and is deleted with the book, through the sidecar handling the `.orbis` already has.
- The vault-wide alternative, [Multi-device sync](multi-device-sync.md), has to be turned on, and publishes one file
  per item per device. That design rules out "anything generated per book" for its file count, and a reader who adds
  automatically generates entries per book.

**Reviewing across books reads every book's `.orbis`**, as the Library reads progress from them.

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
  card: 'meaning' | 'reverse' | 'blank' | 'choice' | 'question';
  result: 'again' | 'hard' | 'good' | 'easy';
}
```

**Reviews are added up, not decided**, like the reading-speed samples in
[Book annotation sync](book-annotation-sync.md#the-rebuild). Each device owns the reviews it recorded, in one record
of kind `recallReviews` in its file for the book, and the book's history is every device's reviews together. Two
devices reviewing while apart both count, and no review overwrites another.

**When an entry is next due is worked out from the history, and never stored.** Every device works out the same
answer from the same reviews, so there is nothing to sync and nothing to conflict. It also means the method can
change later, from simple boxes to FSRS, say, with no migration. The new method reads the same history.

**The proposed method for a first version is boxes** (the Leitner system). An entry moves up a box when the answer is
**Good** or **Easy**, and back to the first box on **Again**. **Hard** keeps it where it is. An entry in box *n* is
due 2<sup>*n*−1</sup> days after its last review. It is simple to explain and to test. Anki's method (the Spaced
Repetition plugin uses a variant) and FSRS are the alternatives, and either can replace it later.

**The history grows for as long as a reader reviews.** How large it gets, and whether old reviews should be
summarised, is a check for the build (see [To check while building](#to-check-while-building)).

---

## Reviewing

**Two places, one recall list:**

- **A Recall list tab in the Navigator**, for the open book. It lists the book's entries, new ones first. Each row
  shows the entry and its first sense or its question, and offers **Edit**, **Show in book** and **Delete**. A
  **Review** button at the top starts a review of the book's due entries.
- **A Recall list view across books**, opened by the command **Review recall list**, in the main window as the
  Library is. It lists every book's entries, can be filtered by book, and reviews the due entries of all of them.

**Cards**, all from what the entry already holds, with no AI:

| Card | Front | Back | Offered when |
|---|---|---|---|
| **Meaning** | The entry | The checked senses and the notes | It is a word or phrase with senses or notes |
| **Reverse** | The checked senses | The entry | It is a word or phrase with senses |
| **Blank** | The sentence, with the entry's words replaced by a gap | The sentence whole, then the senses | The selected words are at most about half the sentence |
| **Choice** | The entry, and four meanings to pick from | Right or wrong, then the senses | It has senses, and the book has at least four entries with senses |
| **Question** | The reader's question | The entry, its sentence and the notes | It has a question |

- **The Blank card is the best of them.** It asks about the words in the place the reader met them, and it costs the
  reader nothing to make:

  > He remained ______ despite every plea.

  It needs enough of the sentence left to be a clue. If the entry is the whole sentence, the card is a gap and asks
  nothing, and if it is most of the sentence, two or three words are too little to answer from. So it is offered
  when the selected words are at most about half the sentence's words.
- **The gap hides the words as selected**, not the entry's text. An entry changed to *to run out of* from a selection
  of *ran out of* hides *ran out of*, since those are the words in the sentence.
- The wrong meanings on a **Choice** card come from other entries, from the same book first.
- On a **Meaning**, **Reverse**, **Blank** or **Question** card, the reader turns the card and answers **Again**,
  **Hard**, **Good** or **Easy**. A **Choice** card is marked by Orbis. Right counts as **Good** and wrong as
  **Again**.
- Each review picks one card for an entry, in turn, from the cards it can make.
- Every card has **Show in book**, which goes to the sentence.
- **From the keyboard**, Space turns the card, and 1 to 4 answer. A screen reader announces the front, the back and
  the answer. See [Accessibility](accessibility.md) and [Reading with the keyboard](keyboard.md).

**Later, a hidden-words card for a passage.** In the editor, the reader marks words in the passage to hide, and the
card shows the passage with those words as gaps. It is the Spaced Repetition plugin's `==hidden words==`. It is not
in the first version, since the **Question** field already gives a passage a card.

---

## The Spaced Repetition format

**Orbis stores the recall list and reviews it. The Spaced Repetition plugin's format is for export**, for readers who
review there. An export copies entries out. It never reads the plugin's reviews back.

The plugin's card formats, checked against its documentation on 2026-11-30 (which says it is "a bit out of date"):

| An entry with | Written as |
|---|---|
| One short sense | `entry:::meaning`, which makes a card each way. `::` would make one card, entry to meaning |
| Several senses or notes | The entry, a line holding only `??` (or `?` for one direction), then the senses and notes, one per line |
| A question | `question::answer`, or the question, a line holding only `?`, then the answer |
| A sentence that can be a Blank card | The sentence with the selected words in `==` and `==`, a fill-in-the-blank card |

A blank line ends a card in that plugin, so blank lines in notes are dropped. Cards go in a deck by tag, for example
`#flashcards/orbis`, with one tag per book under it.

**The export only adds.** The plugin writes its schedule into the file, as a comment such as
`<!--SR:!2026-12-14,12,250-->` after each card it has reviewed. Rewriting a card the plugin has reviewed would lose
that. So an export appends the entries it has not written before and never changes a card already there. Which
entries have been written is kept in the `.orbis`, not as a marker in the note, since a marker could show on the
card.

**Two schedules for the same entries would confuse.** A reader who reviews in the plugin reviews there. The export's
dialog says so, and Orbis's own review does not count the plugin's reviews.

---

## Settings

| Setting | Page | Default | Synced |
|---|---|---|---|
| **Add to recall list automatically** | Look-up | Off | Yes, with the other Look-up settings |
| Where the Spaced Repetition export goes | Look-up, or the export dialog | A note beside the book | Yes |

Nothing else at first. The cards and the box intervals are fixed until readers ask for a choice.

---

## Commands

| Command | When it is offered |
|---|---|
| **Add selection to recall list** | Text is selected in the book |
| **Open Recall list tab** | A book is open |
| **Review this book's recall list** | A book is open and has entries due |
| **Review recall list** | Always; it opens the Recall list view across books |
| **Export recall list for Spaced Repetition** | A book is open and has entries |

---

## Not in this design

- **Orbis finding hard words by itself**, as Kindle's Word Wise does. It needs word-frequency data.
- **AI** to write definitions or questions.
- **Showing entries in the text.** See [Separate from marks and notes](#separate-from-marks-and-notes).
- **Reading the Spaced Repetition plugin's reviews back**, and importing from it or from Anki.
- **The pronunciation glossary.** It stays its own list, and its button stays beside the new one.
- **Books without text**, such as CBZ comics. They have no Look-up, and so no recall list.

---

## Decisions

| Decision | Proposed | Why, and the alternatives |
|---|---|---|
| The name | **Recall list**, chosen; one item is an **entry** | It names the purpose, so a word, phrase, name or passage all fit. *Terms* and *Vocabulary* are too narrow. *Glossary* is taken by the pronunciation glossary |
| Separate from annotations | Yes | One annotation per text would block a word inside a marked passage |
| Saving | One press saves; editing after | Nothing lost on a trip to the browser; adding automatically is the same path |
| Where stored | The book's `.orbis`, through Book annotation sync | Moves with the book, and needs no setup. Vault-wide would need Multi-device sync turned on |
| Add automatically | Off by default; only what a dictionary answered; new until kept | Look-up is also used for names, places and searches |
| Words and passages | A passage is longer than any dictionary headword (`maxDictionaryWords`) | A number Look-up already has |
| Matching | Dictionary form; else the words, ignoring capitals; a passage by place | Each is the natural "same" for what was selected |
| The same thing again | Adds a sentence to the entry, up to five | One thing to remember, with more context |
| A passage's card | The reader's **Question**; without one, not reviewed | A passage does not ask itself |
| Senses kept | The checked ones; all checked at first | Keeps the `.orbis` small without losing anything before the reader chooses |
| The Blank card | When the selected words are at most about half the sentence | Enough of the sentence left to be a clue |
| Review history | Per device, added up; the schedule worked out, never stored | No conflicts, and the method can change without a migration |
| Method | Boxes first | Simple; Anki's method or FSRS later |
| Where review happens | A Navigator tab per book, and a view across books | A reader reviews one book while reading it, and everything at other times |
| Entries in the text | Not shown | Marks own the overlay |
| Hidden-words card | Later | The Question field covers passages first |
| Spaced Repetition | An export that only adds | The plugin keeps its schedule in the file |
| A deleted book | Its recall list goes with it | As its annotations do; the export keeps a copy |

---

## What changes elsewhere

- [Look-up](look-up.md): the action row's new button.
- [Book annotation sync](book-annotation-sync.md): the `recall` and `recallReviews` record kinds, and `recallList`
  in the rebuild.
- [Orbis Data View](orbis-data-view.md): a Recall list section in the book's `.orbis` view.
- [Annotations](annotations.md): a line saying entries are not annotations, and why.
- [Palette Commands](palette-commands.md): the new commands.
- [Terminology](terminology.md) and the [Glossary](glossary.md): **recall list** and **entry**.
- The user guide: a new page for the recall list, Look-up, the command reference and the settings reference.
- The test plans: a new page, and Look-up's.
- The [Roadmap](roadmap.md): an entry for this work.
- The CHANGELOG.

---

## To check while building

1. Whether the versions already released keep a `recallList` in the `.orbis` that they do not know, when they rewrite
   the file. [Annotations](annotations.md#storage) records that 0.1.9 keeps a field it does not know on a mark. A
   list at the top of the file is a different case, and if it is dropped, a device on an older version deletes every
   entry.
2. Whether the Look-up dialog survives a trip to the browser and back, on iOS and Android. Saving at once makes this
   matter less, but the dialog's own state (the **Edit entry** button) depends on it.
3. The size of a typical entry with its senses, Webster's especially, and of a `.orbis` with 300 entries and a year
   of reviews.
4. Whether the sentence can always be found: a selection in a footnote, a table, a heading, or across a chapter's
   end.
5. How "about half the sentence" reads in practice, against real books, and whether a word count is the right
   measure for languages without spaces.
6. In a vault with the Spaced Repetition plugin, whether a deck tag in a note's properties works or has to be in the
   text, and how Markdown in notes shows on a card.
7. The merge rule for two entries for one thing, made on two devices while apart.
8. If FSRS is chosen, the library's license and size, under the policy in
   [Dependency Security](dependency-security.md).
