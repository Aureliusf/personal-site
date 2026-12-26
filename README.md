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

## The sky

The home page draws the coast of Asturias in WebGL, from the sea looking south, with a few Optimist dinghies racing
round two buoys. The light is the sun's at the current hour in Miami. `src/scripts/sky/` holds the sun position, the
colours by hour, the shader, the fleet and the page controller. `fleet.ts` builds the boats, works out their course and
sail trim from the time alone, and draws them upright and mirrored into a texture that the shader lays into the scene.
`compose.ts` decides the layout: the page measures its links, name and role, and the mountains, clouds and moon are
fitted round them, in the live scene and in the stills alike. A visitor who prefers less motion gets the scene drawn
once for their window. Until the scene is ready there is only a plain gradient of the hour. The stills are for
browsers without WebGL, and for loads that take more than five seconds.
Three scripts make the assets, and their output is committed:

- `node scripts/sky/bake-clouds.mjs` grows and lights the clouds into `static/sky/clouds.webp`.
- `node scripts/sky/bake-coast.mjs` raises, erodes and lights the cliffs, the sierra and the Picos de Europa into
  `static/sky/coast.webp`. Add `--draft --preview out.png` to look at a quick version. If the villages move, copy the
  house positions it prints into `fleet.ts`, where their windows are lit.
- `node scripts/sky/stills.mjs` renders the fallback stills, the strips on inner pages and the share image. It needs
  `CHROMIUM` and `PUPPETEER` set to a Chromium binary and a `puppeteer-core` folder. Rerun it after changing the
  shader, the layout, the palette, the fleet, the clouds or the coast. `--sheet --time=0,5,10` makes a contact sheet of
  the boats going round.
