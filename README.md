# Lang

Small language-learning apps that run entirely in the browser. The landing page
(`index.html`) lists them all.

- [Viet Numbers](viet-numbers/) - Vietnamese numbers for English speakers:
  milestones of cards and quick tests, spoken shortcuts, and Build a number.
  Progress is kept in the browser (IndexedDB) and it works offline.

To add an app: put it in its own folder (static files, opened at
`<folder>/index.html`), add covers of one screen of the app: `cover.jpg` (a
1280×720 desktop screenshot) and `cover-640.jpg`, plus `cover-mobile.jpg` (a 2:3
phone screenshot, shown on narrow screens). Then add an entry to `APPS` in
`index.html` (and to the static fallback card list there).
