# Changelog

## 0.4.3 (December 2026; 0.4.4 on Firefox Add-ons)

**Quicker to open and to search**
- The panel loads a moment after you look at a tab, so the first open there is as quick as the rest. It is let go ten
  minutes after you leave the tab.
- When the shortcut comes first, the search box shows while the rest loads, and open tabs are listed before the history.
- "Inside Your Tabs" shows lines as each tab answers, and a page's text is read again only after the page changes.
- The panel's frame sits in a closed shadow root, so a website cannot read its address.

**Keys**
- ⌥Space closes Seek as well as opening it, in every browser (it only opened in Orion).
- Seek no longer takes ⌘T in Orion: it opens the browser's new tab again.

**Fixed**
- A second, rounder corner showed inside the panel's corners in browsers that draw squircles.

## 0.4.0 (December 2026; 0.4.1 on Firefox Add-ons)

**New: plain-words search.** Start with a site's name and say what you want. No tokens, no API calls.
- **GitHub** (`gh`): pull requests, reviews, Actions runs, code, commits, branches, releases and repo pages.
- **Claude and ChatGPT** (`claude`, `gpt`, `ai`): reopen past chats by title, or ask a new question.
- **Gmail and Google Drive** (`mail`, `sheet`, `doc`, `slides`, `drive`): Gmail and Drive filters, in the right account.
- **Inside your open tabs:** finds your words in the text of open pages, and takes you to the line.

**Security**
- The panel works only in a frame Seek made itself, so a website cannot frame it.
- Messages between a page and the panel go only to Seek.
- `javascript:` and `data:` links are never opened.
- Seek no longer runs in private windows.
- Websites can reach only the panel page, not Seek's other files.
- Added [PRIVACY.md](PRIVACY.md).

## 0.3.5

- Fixed: the panel was empty in Firefox when opened over a website.

## 0.3.3

- Works the moment it's installed: it joins open tabs, finds your Gmail accounts and fills the dock.
- A welcome tab teaches the five main moves.

## 0.3.2

- Lighter and quicker: smaller previews, no blur filter, fewer rebuilds.

## 0.3.0

- First Firefox build, signed by Mozilla and updating itself.
- The new tab: the time, the date and a dock.
