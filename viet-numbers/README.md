# Viet Numbers

Vietnamese numbers for English speakers: the Numbers trainer from Grammar Me as a
standalone static page. No backend: crossed milestones are kept in the browser
(IndexedDB), and a service worker caches the app so it works offline after the
first visit.

- **Milestones**: 0 – 5 up to billions, plus spoken shortcuts (hai mốt, trăm
  rưỡi, nghìn tư …). Each milestone shows a few cards, then tests them; a skip
  test crosses a milestone in 5 questions.
- **Build a number**: hear or see a random number up to your level and build its
  name from tiles.
- Audio uses the browser's speech synthesis with a Vietnamese voice when the
  device has one.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page shell |
| `app.js` | Rendering, speech, keyboard (Grammar Me's `numbers.js`, with the server calls swapped for `store.js` and its UI text inline), plus service worker registration and updates |
| `numbers-core.js` | All test logic, copied unchanged from Grammar Me |
| `numbers.json` | Milestones, copied unchanged from Grammar Me (`data/courses/vietnamese-grammar/numbers.json`) |
| `store.js` | IndexedDB progress: `Store.crossed()`, `Store.markCrossed(id, skipped)` |
| `app.css` | Palette and base rules, then Grammar Me's `numbers.css` |
| `sw.js` | Offline cache. **Bump `VERSION` whenever any file above changes, and `APP_VERSION` in `app.js` to match** (it shows on the numbers menu; a test checks they match). |

Updates: the app checks for a new `sw.js` on every launch and whenever it comes
back on screen (a home screen app is usually resumed, not reloaded). A new
version installs in the background and the page reloads into it the next time
it is on the numbers menu or the milestone list, never in the middle of a test.

To pick up changes from Grammar Me, copy `numbers-core.js` and `numbers.json`
over again, and bump the two versions.

## Running and testing

Any static server works (the service worker needs http, not `file://`), e.g.
`node tests/serve.js` and open http://localhost:4173/viet-numbers/.

```bash
cd tests
npm ci
npx playwright install chromium   # once
npx playwright test
```
