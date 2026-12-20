# Seek 2 — design

A Mac-first command bar for the browser. One shortcut on any page; it feels like Spotlight and Raycast, not like a web page.
Taken from: Raycast (action panel, action bar, sections, detail pane, ranking order, Esc clears then closes, ⌃N/⌃P),
Alfred (Quick Look, Large Type, fallback searches, Tab into a site), macOS 26 Spotlight (glass, filters, search history on ↑),
Arc and Command Palette (open tabs first, works on every page via the toolbar popup), Omni (`/` filters), Vivaldi (closed tabs).

## Window
- 780 × 476, centred, top at 16% of the viewport. Narrower than 820 px: full width minus 32 px, no detail pane.
- Glass: the page is captured the moment Seek opens and drawn, pixel-aligned, behind the panel; the panel blurs and tints it
  (backdrop-filter works on it because it is inside the frame). No capture (popup, quota): a solid material.
- Corners 18 px, squircle where the browser supports `corner-shape`; hairline edge, specular top rim, deep soft shadow.
- No heavy dim: the page stays visible (a light 8–14% veil). Clicking outside closes.

## Layout
1. Search bar, 56 px: glyph or token (a site, a filter), the field, a loading shimmer on the hairline below while the browser answers.
2. Body: list on the left (44%), detail on the right (56%).
3. Action bar, 40 px: what is selected on the left; the primary action with ↵ and "Actions ⌘K" on the right.

## List
- Sections in a fixed order: Top Hit (typed address, answer, a habit), Open Tabs, History, Suggestions (your links, Google
  accounts, sites), Bookmarks, Recently Closed, Commands, then "Use “…” with" (Google, Claude, ChatGPT).
- Before typing: Recent Tabs (most recent first, so ↵ goes back to the last tab), This Page (actions), Suggestions (top sites).
- Rows 40 px: icon tile, title with matched letters bold, quiet metadata on the right (Playing, Pinned, 5m ago, 3 unread).
  No domains. Selection: a tinted squircle pill that glides on a spring.

## Detail
- Tab: live screenshot card, title, address, last viewed, window, pinned or playing.
- History: big icon, title, address, visits and last visit. Bookmark: folder path. Account: email and "Tab to search".
- Answers fill it: maths result large, epoch in three zones, JWT and JSON pretty-printed, cron in words with next runs.
- Commands show exactly what they will touch (the tabs a "close duplicates" will close).

## Keys
↑ ↓ ⌃N ⌃P move · ⌘↑ ⌘↓ sections · ↵ primary · ⌘↵ secondary (background tab) · ⌥↵ open here · ⌘K actions ·
Tab search inside the selected site · `/` filters (Tabs, History, Bookmarks, Closed, Commands) · ⇧↑ ⇧↓ select several ·
⌘⌫ close tab or delete from history · ⌘Z undo · ⌘C copy link · ⌘⇧C copy as markdown · ⌘. pin · ⌘Y quick look ·
↑ on an empty field: last search · Esc: leave the action panel, then the token, then clear, then close.

## Ranking
quality (title prefix 1.0, word start .92, host .9, acronym .85, inside title .72, address .6, typo .55, fuzzy .4–.65)
+ frecency (tab recency; history visits, typed visits and recency) + learned picks per typed prefix.
Below .55 quality a result is dropped (tabs keep fuzzy matches). Addresses are normalised (no hash, no utm) to drop copies.
A result you picked twice for what you typed becomes the Top Hit.

## Motion (springs generated from physics as CSS `linear()`; all off with Reduce Motion)
- Open: panel from 0.94 scale, −10 px, 8 px blur, to rest with a slight overshoot; veil fades. Close: 140 ms, faster than open.
- Results: rows keep their identity; re-ranking slides them to new places (FLIP); new rows rise in with a small stagger.
- Selection pill glides; detail cross-fades; screenshots settle from 1.015.
- Switch to tab: the preview grows to fill the window, then becomes the tab.
- Tab into a site: the row's icon and name fly into the search bar as a token.
- Copy: a Mac HUD with a check that draws itself. Close tabs: rows collapse, a toast offers ⌘Z.
- Action panel pops from the bottom-right corner.

## Everywhere
On pages extensions cannot touch (chrome://, the Web Store) the shortcut opens the toolbar popup with the same panel.
