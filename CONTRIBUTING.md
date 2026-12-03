# Adding a theme

1. Make the theme in OpenTodo (*Settings → Appearance → Theme → New theme*) and **Download** it,
   or start from **Download a template**.
2. Add a folder `themes/<name>/` (lowercase letters, digits and hyphens) with:
   - `light.json`, `dark.json`, or both. A pair opens as one theme with two sides.
   - `meta.json`: `{ "added": "<today, YYYY-MM-DD>" }`.
3. In each document:
   - `id` starts with the folder name (`harbour-light`, `harbour-dark`) and is used by no other theme;
   - `name` is yours: no trademarks or other products' names;
   - `author` credits you, or the palette's author for a port;
   - `licence` is an open licence's SPDX identifier (`CC0-1.0`, `CC-BY-4.0`, `MIT`, `Apache-2.0`, …).
     A port of someone else's palette uses their licence and links it in `source`; if its licence is
     unclear, it can't be added.
4. Run the checks (Node 22) and open a pull request:

   ```
   node scripts/fetch-kit.mjs && node scripts/check.mjs
   ```

CI refuses a document the app would refuse, a contrast pair below the app's minimum, a closed licence,
a duplicate id or name, and a folder that doesn't fit in one theme link. A maintainer reviews the rest:
the name, the credit and whether it looks good. `featured.json` is chosen by the maintainers.
