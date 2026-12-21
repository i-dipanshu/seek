# Seek

A Mac-style command bar for your browser, and a calm new tab. Press **⌥Space** on any page and search your open
tabs, history, bookmarks and the web, get instant answers, and act on tabs, all from the keyboard.

- **One list, in the right order:** open tabs, your links, history, then Google, Claude or ChatGPT.
- **Search inside sites:** type `yt`, press **⇥**, type, **↵**. Works for GitHub, YouTube, Gmail, Amazon and more.
- **Instant answers:** maths, time zones, epoch times, byte sizes, JWT and base64 decoding, JSON, cron schedules.
- **Actions on everything:** **⌘K** on any row; close tabs with **⌘⌫** and bring them back with **⌘Z**.
- **Tab previews:** a screenshot of each tab you've visited, beside the list. Everything stays on your device.
- **New tab:** the time, the date and a dock: your sites (as many as you like) and your last 7 tabs as previews.
  Drag icons to arrange them, drag one off to remove it, drag a recent tab onto the dock to keep it, or press **⌘D**
  in Seek to add any page. Type anywhere on the new tab to search. You can turn the new tab off in Seek's options.

## Install from GitHub

**Chrome, Edge, Brave, Arc**
1. Download this repo (Code → Download ZIP) and unzip it.
2. Open `chrome://extensions`, switch on **Developer mode**, click **Load unpacked** and pick the folder.
3. Reload open tabs, then press **⌥Space**. Change the key at `chrome://extensions/shortcuts`.

**Orion**: Settings → Extensions → Install from Disk, and pick the unzipped folder.

**Firefox** (128 or later): install from [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/seek-command-bar/)
(once Mozilla's review is done), or download [seek-0.3.5.xpi](https://raw.githubusercontent.com/i-dipanshu/seek/main/firefox/seek-0.3.5.xpi)
and drag it onto a Firefox window (or Add-ons → ⚙ → Install Add-on From File), then click **Add**. It is signed by
Mozilla and updates itself.
To get Firefox's own new tab back, choose it under Settings → Home → New tabs.

On install Seek works at once, with no reloads: it joins every open tab, takes previews of the tabs you can see, fills
the dock from your most visited and open sites, and finds the Gmail accounts in your history (from tab titles, on your
device). A welcome tab then walks you through five moves, each ticking itself off as you make it.

You can also add Google accounts and links in Seek's options (Chrome: `chrome://extensions` → Seek → Details → Extension
options; Firefox: Add-ons → Seek → Preferences).

In Chrome the address bar keeps the keyboard on a new tab, so click the page (or press **⌥Space**) before typing.

## GitHub, in plain words

Type `gh` and say what you want: `gh my open prs`, `gh review`, `gh failing runs shiba`, `gh deploy runs on main`,
`gh 482 checks`, `gh kafka consumer in go`, `gh new pr`, `gh secrets`, `gh clone`. Or press ⇥ on any GitHub row to search
inside that repo. Seek learns your repos, pull requests, workflows and branches from your own history, turns your words into
GitHub's filters, and opens GitHub's live page, where you are already signed in. No token, no API calls.

## Claude and ChatGPT

Type `claude`, `gpt` or `ai` and words. `claude kafka` reopens your past chat about Kafka (found by title in your history),
`claude projects` opens your projects, `gpt goa` finds that ChatGPT chat or custom GPT, and a question like
`claude how do I size a cluster` starts a new chat with it. `gpt temp …` asks in a temporary chat, `gpt web …` with web search.

## Gmail and Google Drive

`mail unread from rahul with attachment last week` opens Gmail's own search (`is:unread from:rahul has:attachment
newer_than:7d`) in each of your accounts; name one to pick it (`mail work invoices`). Emails you opened before are found by
subject. `sheet budget`, `doc onboarding`, `slides q3 mine` and `drive pdf invoices` find files you opened and search Drive
for the rest; `new sheet` makes one in the account you choose. ⇥ on a Gmail or Drive row searches that account.

## Inside your open tabs

Type three letters or more and Seek also finds the words in the text of your open pages: “Inside Your Tabs” shows the line
and its tab, and ↵ goes there and selects it. Pages the browser has put to sleep are skipped until you visit them.

## Privacy

Seek reads your tabs, history, bookmarks and the text of your open pages only to search them, on your device; page text is never stored. It sends nothing anywhere, except that
the dock loads each pinned site's icon from that site;
links you open go straight to their sites.
Full details: [PRIVACY.md](PRIVACY.md). Seek does not run in private windows.

## License

MIT
