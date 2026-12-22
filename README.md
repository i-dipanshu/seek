# Seek

A Mac-style command bar for your browser, and a calm new tab.

Press **⌥Space** on any page. One box searches your open tabs, history, bookmarks and the web. It understands plain words
for GitHub, Gmail, Google Drive, Claude and ChatGPT, finds text inside your open pages, and acts on tabs. All from the
keyboard, all on your device.

Works in **Chrome, Edge, Brave, Arc, Firefox and Orion**. Free and open source (MIT). No account, no server, no tracking.

---

## Contents

- [Install](#install)
- [The basics](#the-basics)
- [Plain-words search](#plain-words-search): GitHub · Claude and ChatGPT · Gmail and Drive · inside your tabs
- [Instant answers](#instant-answers)
- [The new tab](#the-new-tab)
- [Keyboard](#keyboard)
- [Settings](#settings)
- [Privacy and permissions](#privacy-and-permissions)
- [For developers](#for-developers)

---

## Install

**Firefox** (version 128 or later)
- From the store: [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/seek-command-bar/), once Mozilla's review is done.
- Or now, from GitHub: open [seek-0.4.0.xpi](https://raw.githubusercontent.com/i-dipanshu/seek/main/firefox/seek-0.4.0.xpi)
  in Firefox and click **Add**. If it only downloads, go to Add-ons → ⚙ → **Install Add-on From File**. The file is signed
  by Mozilla, and Seek updates itself.

**Chrome, Edge, Brave, Arc**
1. Download this repo (**Code → Download ZIP**) and unzip it.
2. Open `chrome://extensions`, switch on **Developer mode**, click **Load unpacked** and pick the folder.
3. Press **⌥Space** on any page. To change the key, go to `chrome://extensions/shortcuts`.

**Orion**: Settings → Extensions → **Install from Disk**, and pick the unzipped folder.

### What happens on install

Seek works straight away, with no reloads:
- It joins every tab that is already open.
- It fills the new tab's dock from your most visited sites.
- It finds your Gmail accounts from Gmail tab titles in your history, on your device.
- A welcome tab shows five moves. Each one ticks itself off when you do it.

---

## The basics

| You want to | Do this |
| --- | --- |
| Open Seek | **⌥Space** on any page, or click Seek's toolbar button |
| Jump to an open tab | type part of its name, then **↵** |
| Open something from history or bookmarks | type, pick it, **↵** |
| Search the web | type anything: **↵** searches Google, and the next two rows ask Claude or ChatGPT |
| Open an address | paste it: **↵** opens the site, not a search |
| Search inside a site | select a site's row (`yt`, `github`, `amazon`…), press **⇥**, type, **↵** |
| See every action for a row | **⌘K** |
| Show one kind of result | type `/` and pick tabs, history, bookmarks, recently closed or commands |

Results come in this order: **open tabs**, **suggestions** (your links and sites), **history**, then **Ask or Search**.
Seek remembers what you pick for each search and puts it first next time.

---

## Plain-words search

Start with a word that names the site, then say what you want. Seek turns your words into that site's own search filters
and opens its live page, where you are already signed in.

**No tokens, no logins, no API calls.** Seek uses only your own history and open tabs, on your device. The pane beside the
list shows what Seek understood and the exact filter it built.

### GitHub: `gh`

| Type | Opens |
| --- | --- |
| `gh my open prs` | your open pull requests |
| `gh review` | pull requests waiting for your review |
| `gh my merged prs last week` | your pull requests merged in the last 7 days |
| `gh failing shiba` | failing Actions runs in your repo with "shiba" in its name |
| `gh deploy runs on main` | runs of the deploy workflow on `main` |
| `gh 482` · `gh 482 checks` · `gh 482 files` | pull request #482, its checks, its changed files |
| `gh code kafka consumer in go` | code search: your organisation first, then all of GitHub |
| `gh new pr` · `gh new issue in ui` | GitHub's page for a new one |
| `gh secrets` · `gh webhooks` · `gh settings` | that page of the current repo |
| `gh clone` | the clone commands, ready to copy |

On a GitHub page, `gh` acts on that repo, pull request, branch or file. Seek learns your repos, workflows and branches
from the GitHub pages you visited. Those repos show up as rows; **⇥** on one searches inside it.

### Claude and ChatGPT: `claude`, `gpt`, `ai`

| Type | Opens |
| --- | --- |
| `claude kafka` | your past Claude chat with "kafka" in its title |
| `claude how do I size a cluster` | a new Claude chat with that question |
| `claude projects` | your Claude projects |
| `gpt goa` | your past ChatGPT chat or custom GPT with "goa" in its title |
| `gpt temp what is rust` | ChatGPT, in a temporary chat |
| `gpt web weather in goa` | ChatGPT, with web search |
| `ai explain monads` | the question, for Claude and for ChatGPT |

Past chats are found by their titles in your history.

### Gmail and Google Drive: `mail`, `sheet`, `doc`, `slides`, `drive`

| Type | Opens |
| --- | --- |
| `mail unread from rahul last week` | Gmail search `is:unread from:rahul newer_than:7d`, in each of your accounts |
| `mail work invoices` | the same kind of search, only in the account labelled "Work" |
| `mail pdf from bank last 3 months` | emails from "bank" with PDF attachments |
| `mail invoice` | a Gmail search, plus emails you opened before with "invoice" in the subject |
| `sheet budget` | the "Budget" sheet you opened before, plus a Drive search for spreadsheets |
| `slides q3 mine` | Drive search for presentations you own about "q3" |
| `drive pdf invoices` | Drive search for PDFs about "invoices" |
| `new sheet` · `new doc me` | a new sheet, or a new doc in the account labelled "Me" |

Gmail understands words like `unread`, `starred`, `important`, `sent`, `drafts`, `from X`, `to X`, `label X`,
`with attachment`, `pdf`, `today`, `yesterday`, `last week`, `last 3 months`, `older than a year` and `promotions`.
**⇥** on a Gmail or Drive row searches inside that account.

### Inside your open tabs

Type three letters or more, and Seek also looks for your words in the text of your open pages. **Inside Your Tabs** shows
the matching line and its tab; **↵** goes to that tab, scrolls to the line and selects it.

The text is read inside each page while you search. It is never stored or sent. Tabs the browser has put to sleep are
skipped until you visit them.

---

## Instant answers

Seek works these out as you type. **↵** copies the answer.

| Type | Answer |
| --- | --- |
| `(12 + 8) * 3` | `60` |
| `14:30 utc` | that time in your time zone |
| `1734567890` | the date of that epoch time |
| `3 weeks ago` | the date |
| `5 GB in MB` | `5,000 MB` |
| `*/15 * * * *` | the cron schedule in words, with its next runs |
| JSON, base64 text or a JWT | it checked, tidied or decoded |

---

## The new tab

The time, the date, and a dock:
- **Your sites:** as many as you like. When they don't fit, the dock scrolls sideways.
- **Your last 7 tabs,** as small previews.

Using the dock:
- Click an icon to open it, or press **1–9** for the first nine.
- Drag icons to arrange them. Drag one off the dock to remove it.
- Drag a recent tab onto the dock to keep it, or press **⌘D** in Seek on any page.
- Type anywhere on the new tab to search.

Don't want it? Turn it off in Seek's settings. In Firefox, pick your new tab under Settings → Home → **New tabs**.

---

## Keyboard

| Key | What it does |
| --- | --- |
| **⌥Space** | open or close Seek |
| **↑ ↓** or **⌃P ⌃N** | move; **⌘↑ ⌘↓** jumps between sections |
| **↵** | run the selected row |
| **⌘↵** | open in the background |
| **⌥↵** | open in this tab |
| **⇥** | search inside the selected site |
| **⌘K** | every action for the selected row |
| **⌘C** · **⇧⌘C** | copy the link · copy it as a Markdown link |
| **⌘Y** | Quick Look: the tab's preview, full size |
| **⌘D** | add the page to the new tab's dock |
| **⌘.** | pin or unpin the tab |
| **⌘⌫** | close the tab, delete from history, or remove the bookmark |
| **⌘Z** | undo the last close or delete |
| **↑** in an empty box | bring back your last search |
| **Esc** | step back: clears first, then closes |

---

## Settings

Type `seek settings` in Seek, or open the extension's options from your browser's extensions page:
- **Google accounts:** one per line, as `Label = you@example.com`. Seek fills these in from Gmail tab titles on install.
- **Your links:** one per line, as `Name | https://address | extra words`. Only web addresses are accepted.
- **New tab:** on or off (Chrome, Edge, Brave, Arc).

In Chrome the address bar keeps the keyboard on a new tab, so click the page (or press **⌥Space**) before typing.

---

## Privacy and permissions

Seek reads your tabs, history, bookmarks and the text of your open pages **only to search them, on your device**. It has
no server and no analytics, and it sends nothing to anyone.

It makes one request on its own: for each site pinned to the dock, it loads that site's home page once, without cookies,
to find its icon. Everything else it opens is a page you chose.

Seek does not run in private windows. The full policy, with every permission explained, is in [PRIVACY.md](PRIVACY.md).

---

## For developers

Plain JavaScript, HTML and CSS: no build step, no dependencies. What runs in the browser is exactly what is in this repo.
One `manifest.json` serves Chrome and Firefox.

| File | What it does |
| --- | --- |
| `overlay.js` | runs in each page: shows the panel, and searches the page's text for Seek |
| `bg.js` | the background: the shortcut, previews, first run |
| `panel.html`, `first.js`, `panel.js`, `keys.js` | the panel, its first checks, and its keys |
| `engine.js`, `match.js` | what to show for what you typed, and ranking |
| `github.js`, `gh-*.js` | GitHub in plain words |
| `chats.js`, `google.js`, `gw-words.js` | Claude and ChatGPT; Gmail and Drive |
| `answers.js`, `commands.js` | instant answers; commands on tabs |
| `home.html`, `dock.js` | the new tab |

To release for Firefox, bump `version` in `manifest.json` and run `scripts/sign-firefox.sh` (it needs Mozilla API keys in
`~/.config/seek/amo.env`). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

MIT
