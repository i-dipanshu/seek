# Seek privacy policy

Seek has no server and no analytics. It sends no data to its developer or to anyone else.

## What Seek reads, and why

| Data | Why | Where it stays |
| --- | --- | --- |
| Open tabs (titles, addresses) | to search and switch to them | read when you open Seek, and a moment after you look at a tab so the first open is quick; not stored |
| History, bookmarks, recently closed tabs, top sites | to search them and to fill the dock at first | read from the browser; not copied |
| The text of your open pages | "Inside Your Tabs": to find your words in them | read only when you search, inside each page, and kept in that page's memory until the page changes; never written to disk or sent |
| Pictures of tabs you look at | previews in the panel and the dock | the browser's extension storage on this device, for your most recent tabs; deleted when a tab closes |
| Google account addresses found in Gmail tab titles, and links you add | to search each account and your own links | the browser's synced extension storage (synced only by your browser, to your own browser profile) |
| What you picked for each search | to rank your usual picks first | extension storage on this device |

## Network

Seek opens the pages you choose, on the sites you choose. The one request it makes by itself: for each site pinned to the
new tab's dock, it loads that site's home page once to find its icon, without cookies.

## Permissions

- **All websites**: to show the panel over the page you are on, take previews, and search the text of open pages.
- **Tabs, history, bookmarks, recently closed tabs, top sites**: to search them.
- **Storage, unlimited storage**: to keep previews, settings and your picks on your device.
- **Scripting**: to add the panel to tabs that were open before Seek was installed.
- **Favicon** (Chrome): to show sites' icons from the browser's own cache.

Seek does not run in private windows.

## Your control

Remove a preview by closing its tab. Clear everything Seek kept by removing the extension. The code is open:
https://github.com/i-dipanshu/seek
