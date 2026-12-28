# Table of contents repair

← [Design docs](README.md)

For an EPUB whose table of contents doesn't link to its chapters, the reader can ask Orbis to fix it. Orbis
builds another from the book's text, and the reader checks it. Nothing is added or changed until the reader asks. The
guide covers how to use it: [Table of contents repair](../guide/reading-a-book.md#table-of-contents-repair).

---

## Decisions

- **The reader asks, and checks.** The rules can be wrong about a line, so what they find goes in a dialog first. The
  offer is a line and a button in the Contents tab, only in a book that needs it. There is no notice at a book open.
- **One name for both repairs.** Some books list their chapters with links that go to the wrong place, and others don't
  list them. The button is **Fix table of contents** in both, since which one it is isn't known until the text has been
  searched.
- **No on/off switch.** It shows only in books that need it, and does nothing until selected.
- **The book file never changes**, and neither does what Orbis keeps of the book's own table of contents. Going back
  is a matter of taking the built one out.
- **The dialog closes when the work is done.** The book opens again behind it, so the reader goes from **Fixing…** to
  the new entries and never sees the old ones come back. It stays open if the table of contents couldn't be saved.
- **Going back is a quiet button.** **Restore original** is small gray text after the last entry, since few readers want
  it. The command has the full name, **Restore original table of contents**.
- **One table of contents is in use.** foliate, the Contents tab, chapter counts, exports and Listen all read
  `book.toc`, so the built one takes its place before the book is opened. Nothing else asks which one it is, apart
  from what is listed under [What depends on which one](#what-depends-on-which-one).

## Which books are offered it

Two checks, in `src/find-toc.ts`. The second reads the whole book, so most books never get to it.

1. **`mayMissChapters`:** one stretch without an entry covers more than half of the book, and the book has at least 8,000
   words. By how much is covered, not by how many entries there are, since sixty entries that all lead to the first page
   are no better than none. The location index knows where each entry leads, so this costs nothing.
2. **`missesChapters`:** the text has chapters to find, and most of them aren't in the book's own table of contents. A
   novel without chapters has a long stretch too, and a button there would only say **No chapters found.**

**The stretch has to be longer for names and parts** than for numbered chapters: 80% of the book, not half. Numbered
chapters are the surest find. A Bible's entries can lead to a page of chapter numbers for each book, with most of the
text in between, and a table of contents that only puts its own names in better places isn't worth offering there.

Numbered chapters that start again at 1, with no parts to hold them, need the longer stretch too. They can be several
novels in one book, and a new list wouldn't have the novels' titles.

**The search is quiet and runs once** (`BookToc.lookForChapters`). It starts when the index is ready and reads one part
of the book at a time, when the page is idle, so a page turn doesn't wait for it. It stops if the book closes. The
answer is kept with the locations cache (`missesChapters` in `<book>.pages.json`), and goes when that is made again. It
has no setting, since most books are never searched and the rest are searched once.

The command searches any EPUB, whatever the checks say. Two things keep it from replacing a good table of contents:

- **A notice instead of the dialog** when the book already has all that it finds (`hasNothingNew`), since a new list
  could only leave some out. A book with sections under its chapters can have ten times as many entries as the search
  finds. A book already fixed still gets the dialog, so that the reader can choose other entries.
- **The dialog says how many entries the original has**, since a list with something new can still be shorter.

**Links that are each one chapter off lead to nearly every chapter,** so the notice needs more than that. A name must be
where the book's own entry of that name leads. The dialog also opens when a third of the numbered chapters or more have
only entries with other chapters' numbers. Where the entry with a chapter's own number leads says less, since that can
be its notes.

## How chapters are found

`findToc` (`src/find-toc.ts`) reads the book as lines (`linesOf` in `src/reader/book-lines.ts`): a line is the text
from the start of one block to the start or end of the next, or to a line break. It has no Obsidian or screen code.

**By name first**, when the book's own table of contents has names. Each is looked for as a line, or up to four lines
together, with or without its number. The longest run of names in the book's order is used, when at least half are
found. A list, such as a printed contents page, is left out. Levels are kept.

A name that isn't in the text keeps its own link when that works (`placeByLink`): no other entry's link goes to the same
line, and it comes between the entries before and after it. A page headed *Dedicated to* is an example, for an entry
called *Dedication*. A link to a page with only a picture isn't kept, since an entry has to start at a line. The dialog
gives the number of names with neither.

**By number otherwise.** This also comes first when there are more than twice as many numbered chapters as names found,
in a book with more than half of its text in one stretch without an entry. The names found must leave a stretch that
long as well. Then they are only what comes before the chapters, or a few headings that a converter picked out. Names
that cover the book are kept, since the numbers can be the sections of each named chapter, or start again in each novel
of a collection.

A chapter is a line that is a chapter word and a number, a number alone, or in a heading tag a number and a title. The
kind with the most matches is used when all of these are true:

- there are at least three, not close together like a printed contents page
- at least 80% follow on from the one before or start again at 1, since books miscount
- they cover at least half of the book, and leave no gap that would qualify the book again
- numbers alone start at 1, so printed page numbers left in the text aren't chapters

A short line after the number becomes the title when at least half of the chapters have one. A sentence doesn't, and
neither does speech, which has its punctuation inside the quotation marks. Parts hold the chapters after them. A
prologue and an epilogue are added. Parts that all come after the last chapter aren't the book's: they can be the
numbered sections of a license, or the start of another book that is advertised at the end.

In a book with none of those chapters, the parts are the entries when there are at least three and they pass the same
tests (`numberedByPart`). A poem in twelve books is an example. This is only for a book whose own table of contents
leaves a gap that would qualify it. The command works in any book, and a few parts are no better than a table of
contents that has the chapters. A link to a page with only a picture counts, since a chapter's title can be one.

A printed list of three parts is too short to be known as a list by itself, and one that has the chapters too can be
long enough to look like the book. So parts that cover less than a fifth of what the same parts cover elsewhere are
left out (`notRepeated`). Most of them have to be the same, not all, since the text can leave out a part's heading. In a
collection, the parts of each volume are kept, unless the volume is less than a fifth as long as another one with the
same part numbers.

**Not kept:** when the chapters come from their numbers, the book's own entries for other pages, such as a preface or a
glossary, aren't in the new table of contents.

**Not covered:** collections that list their books but not the chapters in them, headings without a number that the
book's own table of contents doesn't name, languages other than English, and formats other than EPUB. MOBI and AZW3
sections have no paths to link to.

## Links

A chapter's link is its file and how many letters come before the heading, such as `chapter.xhtml#orbis-at-10234`.
Whitespace isn't counted. A heading at the start of its file has a link to the file.

- **Not an added `id`.** A saved place (CFI) includes the ids around it, so a new one could move annotations.
- **Not a path through the elements.** The page on screen and the copy that exports read have the same text, but not
  always the same elements: HTML gives a table its missing `<tbody>` and ends a `<p>` at a `<div>`. A path from one led
  to the wrong place in the other, mostly in tables.

`anchorElement` (`src/reader/book-anchor.ts`) is the one lookup for a fragment, a book's own or one of these. Chapter
sizes, exports, search and Listen use it, and `giveBuiltToc` (`src/built-toc.ts`) gives it to foliate through the
book's `resolveHref` and `getTOCFragment`. foliate copies both when it opens a book, so this comes before `view.open`.

A page asks for every chapter of its file at each turn, so a document's text is read once and then searched
(`blockAt`).

## Where it's kept

`builtToc` in the book's `.orbis`, beside `toc`, which stays the book's own:

| Field | |
|---|---|
| `sections` | How many files the book had. With another number, or a link to a file it doesn't have, the book was replaced, so its own table of contents is used and the offer comes back |
| `entries` | The chapters, in the shape of `toc` |

It is recorded per device, as the reading-records decision is, so a device that hasn't seen it can't take it away. See
[Book annotation sync](book-annotation-sync.md). A closed book's chapters come from `keptToc`: the built one, else the
book's own.

## What depends on which one

Fixing and restoring both open the book again where it was, in every tab it's in, and in the mode it was in
(`reopenBook`) rather than the one that books are set to open in. Neither starts while the book is being recorded, since
that would stop the recording. Then:

| Data | What happens |
|---|---|
| Passage selections, notes, bookmarks, recall entries | Stay in place, and their chapter is looked up again (`chaptersAt`), in a copy prepared as the page on screen is, since that is where their places are from. One that arrives later from a device with the other table of contents is corrected at the next open |
| Location index | Measured again. The cache says which table of contents it is for (`tocKey`), so another device's isn't used for the wrong one |
| Places found for the recall list | Found again, since each names its chapter |
| Recordings | Kept, in a folder for each table of contents (`toc-<key>` in the book's recordings folder). A track is known by its chapter's number, so in one folder a chapter would play what was recorded for another |
| Finish-by goal | Date kept. An end point that isn't in the new table of contents becomes the end of the book |
| Reading sessions, generated notes, exports | Not changed |

The key is made from the links (`tocKeyOf`), so building the same chapters again finds the same recordings.

**A part always holds chapters.** Elsewhere, an entry with others under it is a set of chapters only when they are in
more than one file (`containsChapters` in `src/toc-utils.ts`), which is what tells a part from a chapter with its
sections. The books that need this often have all of their text in one file, so a whole volume would be one chapter: a
row in the exports, a stop for **Next chapter**, and recording tracks cut by length. So `giveBuiltToc` marks an entry
named as a part, such as *Part Two* or *VOLUME II*, and it opens into its chapters. It goes by the name, so nothing more
is kept. A book's own table of contents isn't marked, since its recordings are known by their number in the list.

An older version of Orbis reads only `toc`, so it shows the book's own table of contents.
