# Personal site

Install dependencies with `npm ci`, run `npm run dev` for local development, and
run `npm run build` to generate the site in `dist/`.

## Updating the resume

Keep your private ResumeQuiver export at `resume/AurelioFlorez-Resume.yaml`.
The entire `resume/` directory is ignored by Git. The renderer in
`scripts/resume/` comes from ResumeQuiver and uses the same PDF layout, selection
flags, and hidden contact fields. Entries and bullets default to selected when
the flag is omitted.
Experience and project entries with no selected bullets are omitted.
The template uses slightly tighter line spacing to keep the current resume on
one page.

When the local YAML is present, every site build validates it and regenerates
`static/resume.pdf`. While `npm run dev` is running, edits to the YAML or renderer
also regenerate the PDF automatically. Invalid YAML fails the build.

Commit the updated `static/resume.pdf` along with any renderer changes. A fresh
checkout or deployment without the private YAML uses that committed PDF. Astro
serves it at the existing `/resume.pdf` URL via `public/` and `dist/`.

To generate just the site's resume from your local YAML:

```sh
npm run resume:build
```

To render another YAML export, optionally choosing an output path:

```sh
npm run resume:render -- path/to/resume.yaml output/resume.pdf
```

Only the public PDF and renderer belong in Git. Keep YAML exports private.
Deploy through the site's normal build process. Run `npm run resume:test` for
the date formatting tests.

## Updating the AI usage page

`/ai` is built from `src/data/ai-usage.json`. Refresh it with:

```sh
node scripts/update-ai-usage.mjs
```

The script adds up every source in `~/.config/ai-usage/sources.json`, which stays
out of this public repo. Each source has a `name`, a `type` and a `command`, usually
an `ssh` call:

| Type | What `command` runs | Also needs |
| --- | --- | --- |
| `t3` | The `t3` CLI, 0.1.18 or newer, with T3 Code running there | `baseDir`, if T3 Code's data isn't in `~/.t3` |
| `t3-server` | `python3 -` on a machine with an older T3 Code, as the user who runs it | |
| `hermes` | `python3 -` on a machine with Hermes. Counts every `~/.hermes*` agent there | |
| `litellm` | `psql -qAt` on LiteLLM's database | `keys`, the key aliases to count |

```json
[
  { "name": "laptop", "type": "t3", "command": ["t3"] },
  { "name": "agent", "type": "hermes", "command": ["ssh", "my-server", "python3 -"] }
]
```

If any source can't be read, the script stops and writes nothing. That includes a T3 Code
that hasn't been allowed to read a provider's usage, which would otherwise count as zero. Don't list a
LiteLLM key used by a machine that already has a `t3` source, or its tokens count twice.

Add `--publish` to commit the file straight to `main` on GitHub instead, which
deploys the site. The file must already exist there.

## The boats

About shows a small live scene, decoration only. `src/scripts/boats/` holds the sun position, the colours by height of
the sun, the boats, the shader and the loop that runs it. It loads on About alone, after the page. The two textures in
`static/boats/` are half-size copies of baked ones; the scripts that baked them are on the Asturias branch.

- `node scripts/boats/stills.mjs` renders the stills shown before the scene loads and without it. It needs Chromium and
  `puppeteer-core`, see the top of the file. Run it after changing the scene.

The four lines between the code and the sections cross a strip of map, the mouth of Government Cut in Miami, drawn from
NOAA's electronic charts. `scripts/chart/strip.py` makes `src/data/strip.json` from them; the top of the file says how, and
`strip.json` beside it says what to show. The tide in it is computed on the same charts, ahead of time: `bed.py` lays out
the coast and the depths, `tide.mjs` runs the shallow water equations over a tide (about twenty minutes), and `pack.py` packs
the result into `src/assets/tide.bin`, which `src/scripts/current.mjs` plays 480 times faster than life. It is a simplified
model, checked against NOAA's current predictions, and not a forecast.

The water runs on behind the page. `src/scripts/page.mjs` measures the words and thins the water out around them, so new text
needs nothing done. `src/scripts/harbour/` holds the boats. One sails to the first section's port and back. A click on open water
brings another, of nine kinds in turn, and a double click drops a buoy: three or more in quick succession start a regatta. Ships
keep to the lanes, and everything smaller keeps clear of them.
`film.mjs` works all of it out half a second ahead and hands it to the browser as animations, so that boats glide while the page is
busy. A machine that keeps bringing frames late gets fewer drawings of the water, and then fewer boats (`pace` in `Ridges.astro`).
Every movement of the water is the computed current: the bars lie along it, and patches of light drift
with it as floats would. `MORE` in `src/scripts/current.mjs` multiplies it, the same everywhere. Only the boat and the hand
disturb it, and the current carries that off too.

The four lines follow the shipping lanes: `route` in `strip.json`, as latitudes and longitudes. The build fails if one of them
touches land or a jetty at any width of window, or if the point is off its lane. `src/scripts/crane.mjs` draws the crane where each one ends.
