# Changelog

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
