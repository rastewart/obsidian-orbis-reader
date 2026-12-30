# Palette Commands

← [Design Docs](README.md)

Twenty-nine commands stand in for a menu or a settings page. They cover the page-numbers settings, What's new, four
display style settings, two reading settings, the reader theme and font lists, the marks bar's four actions,
auto-scroll's bar, play and speed, the reading ruler and its three settings, and listening's play, skip and speed. The
code is in `src/palette-commands.ts`, and the command reference is in the guide
([Command Reference](../guide/command-reference.md)). Its status is in the [Roadmap](roadmap.md).

---

## Why

**A command is the other way to reach something.** The palette is searchable, works the same on every device, and a
command can be given a hotkey. A reader who changes a setting while reading should not have to leave the book for the
settings, or open the display style menu, find the tab and find the control. And a reader who uses the keyboard, or
cannot easily use a pointer, needs every action they take often to have a command (see [Keyboard](keyboard.md) and
[Accessibility](accessibility.md)).

**The rule.** An action a reader takes while reading, which today needs a menu, a bar's button or a settings page,
has a command. Settings changed once, at setup, do not.

Before this change, every item on the reader's More options menu already had a command. The gaps were the display
style menu, the marks bar, listening's transport and a few reading settings.

---

## The commands

| Command | What it does | Offered when |
|---|---|---|
| Cycle page numbers or locations | Sets **Page numbers or locations** to the next value, in the order Page numbers, Locations, Both. A notice names the new value | Always |
| Toggle page breaks in the text | **Show page breaks in the text** on or off. With **Locations** set, the notice says no page breaks show | Always |
| Show what's new | Opens What's new, as the button on the settings page does | Always |
| Toggle bold text | **Bold text** on or off | A book is open |
| Cycle paragraph indent | Sets **Paragraph indent** to the next value, in the order Follow the book, None, Small, Medium, Large. A notice names the new value | A book is open |
| Cycle hyphenation | Sets **Hyphenation** to the next value, in the order Follow the book, On, Off. A notice names the new value, and says when this device cannot hyphenate | A book is open |
| Toggle page turn animation | Switches **Page turn** between None and Slide. A notice names the new value | A book is open, in **Paged mode** |
| Toggle toolbar progress indicator | The progress indicator **On the toolbar** off, or on again in the same place. In Focus mode, or with no book open, a notice says which | Always |
| Toggle focus mode progress indicator | The same for the one **In Focus mode**, with the notice outside Focus mode | Always |
| Toggle page arrows | **Show page arrows** on or off | Always |
| Switch reader theme | A searchable list of the reader themes the **Reader theme** list offers | A book is open in any tab |
| Switch font | A searchable list of the fonts the **Font** list offers | A book is open in any tab |
| Look up selection | The marks bar's **Look up** | A book is open |
| Add note to selection | The marks bar's **Add note** | A book is open |
| New recall entry | The Recall list tab's **New entry** | A book is open |
| Add or edit recall entry for selection | The Look-up dialog's **Add recall entry** | A book is open |
| Open Recall list tab | Opens the Navigator on the Recall list tab, as the other tab commands do | A book is open |
| Review this book's recall list | The Recall list tab's **Review** | A book is open and has an entry with a card |
| Export recall list… | The ⋯ menu's **Export recall list…**, a note of cards for the Spaced Repetition plugin | A book is open and has an entry |
| Toggle recall entries in the book | The Recall list tab's **Show recall entries in the book**, the same switch as the Reading behavior page's setting | A book is open |
| Copy selected text | The marks bar's **Copy text** | A book is open |
| Copy link to selection | The marks bar's **Copy link to selection** | A book is open |
| Toggle auto-scroll | Opens the auto-scroll bar, paused, or closes it. In Paged mode, a notice says it needs Scrolled mode | A book is open |
| Play or pause auto-scroll | Plays or pauses. With the auto-scroll bar closed, opens it and plays. In Paged mode, a notice says it needs Scrolled mode | A book is open |
| Increase auto-scroll speed | Speed up by 25 wpm, to 800. A notice names the new speed | A book is open |
| Decrease auto-scroll speed | Slow down by 25 wpm, to 50. A notice names the new speed | A book is open |
| Toggle reading ruler | Turns the reading ruler on or off, the same as its button. In Paged mode, a notice says it needs Scrolled mode | A book is open |
| Cycle reading ruler height | Sets **Height** to the next value: 1, 3, 5, 7, then 9 lines. A notice names the new value | A book is open |
| Cycle reading ruler dimming | Sets **Dimming** to the next value, in the order Light, Medium, Strong. A notice names the new value | A book is open |
| Cycle reading ruler handle | Sets **Handle** to the next value, in the order Off, Left, Right. A notice names the new value | A book is open |
| Play or pause listening | Plays or pauses. With the listening bar closed, opens it and plays | A book is open |
| Skip back | Back by the **Rewind button** distance | Audio is playing or paused |
| Skip forward | Forward by the **Forward button** distance | Audio is playing or paused |
| Increase listening speed | Speed up by 0.1×, to 3×. A notice names the new speed | A book is open |
| Decrease listening speed | Slow down by 0.1×, to 0.5×. A notice names the new speed | A book is open |

### Names

The palette's existing verbs: **Toggle** for on and off, **Cycle** for three values or more, **Switch …** for a
searchable list, as **Switch display style** is, with no ellipsis, as it has none. No command name includes "Orbis
Reader", because Obsidian puts the plugin's name in front of each one. **Show what's new** is not a toggle: it opens a
dialog, as **About Orbis Reader** does.

**Toggle page turn animation**, not "Toggle page turn". **Toggle scrolled mode** already switches between Paged and
Scrolled mode, and "page turn" alone could be read as that.

### No default hotkeys

As every command: the reader binds keys in **Settings → Hotkeys**. `commands-hotkeys.test.ts` checks it.

---

## How each one works

**Each goes through the path its menu or setting uses**, so the book and every other open surface follow it, and the
command cannot drift from the control it stands in for.

- **Device settings** (page numbers, page breaks, progress indicator, page arrows, the reading ruler's three):
  `setDeviceSetting`, then `refreshViews()`, as the settings page's `setControlValue` does. Never written to
  `data.json`, so nothing is saved or published.
- **Display style settings** (bold text, paragraph indent, hyphenation, page turn, reader theme, font): the stored value
  and the `orbis:settings-change` announcement, as the display style menu's `saveSetting` and the existing display
  commands do. They change the display style in use, as **Increase font size** does.
- **What's new**: `openWhatsNew`, which the settings button calls.
- **The selection commands press the marks bar's own button.** The bar holds what is selected in a closure, the
  bar on a computer and on a phone are built separately, and each button already knows its mode (a new selection, a
  selection over an annotation, a tapped passage mark). Pressing the button does exactly what a tap does, including which
  actions a mode offers and whether the bar closes: a selection over an annotation has no **Add note**, as it has no
  note button, and the copy buttons leave the bar up, as a tap does (see [Annotations](annotations.md)). The pattern is
  the More options menu's (see [Toolbar & Content Panel](toolbar-and-panels.md), "Buttons that do not fit"). The
  buttons carry `data-orbis-action`, so a command finds its button without depending on its label.
- **Auto-scroll and listening**: each controller's own play and speed functions, and listening's skip, which their
  buttons call. How auto-scroll's play works with the palette over the book is in
  [Auto-scroll](auto-scroll.md#what-pauses-it).

### Notices

A command says what it did **when the page does not show it**: a value with three settings or more (page numbers,
paragraph indent, hyphenation, the reading ruler's settings), a change that shows only on the next page turn (page
turn), a speed, and page breaks set while **Locations** hides them. The ruler can be off or hidden while its settings
change, and a small page has fewer lines clear than are set. A change you can see on the page (bold text, page arrows,
the progress indicator, a theme, a font) has no notice, as **Toggle scrolled mode** has none, except in a book that has
pages only.

A selection command with nothing selected says so: *Select a passage first.* One the selection does not offer says
*Not available for this selection.* A command that quietly does nothing is indistinguishable from one that never ran.

### Offered when

A command is hidden when it cannot do anything (`checkCallback` returns false), as the palette's other commands are.

- The device settings and What's new are offered always. They change what every book shows, and you may want to set
  them before opening one.
- The display style settings need a book open, as the existing display commands do.
- The reading ruler's three settings need one too, though they are device settings, as **Toggle reading ruler** does.
  They are for adjusting the ruler while looking at it.
- **Switch reader theme** and **Switch font** need a book open in any tab, not only the active one, as **Switch display
  style** does: notes beside a book is the usual layout, and the point is to watch the book change.
- **Toggle page turn animation** is hidden in Scrolled mode, where the setting is hidden too.
- **Skip back** and **Skip forward** are hidden until audio has started, since before then there is nothing to skip
  through.
- **The selection commands are offered whenever a book is open**, not only while something is selected. Opening the
  palette moves the keyboard out of the book, and a command offered only with a selection would be hidden exactly
  when its notice is the useful answer.

---

## Left out

- **One command per progress indicator mode.** **Cycle reading progress display** covers them.
- **One command for both progress indicators.** Changing whichever one is on screen would make a hotkey do two things,
  and changing both would undo a choice made for one of them.
- **Toolbar button visibility.** The More options menu holds every hidden button.
- **Character, word and paragraph spacing.** Six commands for settings rarely changed while reading. Added if asked.
- **Turning pages with the keyboard.** Rarely needed.
- **Setup** (the library, book sources, devices, dictionaries). Done once, in settings.
- **Open Orbis Reader settings.** Obsidian has no public way to open a plugin's settings page.

---

## Testing

- `palette-commands.test.ts`: the three-value cycles, what a command does to the stored value, and when each is
  offered.
- `commands-hotkeys.test.ts`: no default hotkeys, the new commands included.
- e2e `commands.ts` runs every command the palette offers with a book open. **Play or pause listening** is skipped,
  as the full-screen audio player is: it starts reading aloud.
- `auto-scroll-command.test.ts`: **Play or pause auto-scroll** with the bar closed, with a panel open and with the
  palette over the book, and the speed's limits.
- e2e `palette-commands.ts`: the page-numbers and display commands change what the book shows, the auto-scroll and
  reading ruler commands change the open book, and the selection commands act on a selection. Auto-scroll's are also run
  from Obsidian's own palette.
- Manual: the [Settings and commands](test-plans/settings-and-commands.md) test plan.
