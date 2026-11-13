# Building

This page is for working on the package itself: how the default e-mails are
built, what is committed and what is shipped, and why a consumer needs none
of it. An application that uses `@softistx/janus-mail` never runs this build.

```sh
cd packages/janus-mail
bun run build        # build:mail, then the TypeScript build
bun run build:mail   # the e-mails alone
```

**The build needs Node `^22.22.3`, `^24.15.0` or `>=26` on the `PATH`.**
`bun run` starts `maizzle` by its `#!/usr/bin/env node` line, so Maizzle
runs on the Node installed — Bun stands in only where there is none — and
Maizzle 6.1.7 depends on `postcss-merge-longhand` 9, whose
`Set.prototype.difference` Node 20 lacks: under Node 20 the build fails
inside `postcss-merge-longhand`. CI does not rely on the runner's Node: its
setup action installs Node 24 with `setup-node` on any runner.
Sending needs none of this: `@softistx/mail` and its transports
run on Node 20 or later.

## Maizzle runs at our build, never at the consumer's

The e-mails are compiled once, when this package is built: Maizzle, Vue,
Tailwind CSS and the `@softistx/mail-*` build packages are **devDependencies**.
The tarball carries their output — HTML and text per locale, and a manifest —
and at send time `@softistx/mail/renderer` fills its placeholders. A consumer
installs `@softistx/mail` and nothing that builds.

```text
packages/janus-mail/
  mail/                    the Maizzle project — not shipped
    maizzle.config.ts      presets({ only: the 9 }), ui(), i18n()
    locales/en.json        {} — the presets' messages, unchanged
    locales/fr.json
  mails/                   what the build wrote — inlined into dist/, never committed or shipped
    mail-manifest.json
    en/verify-email.html   en/verify-email.txt   …
    fr/verify-email.html   fr/verify-email.txt   …
  mails-brandable/         the same, built for a colour chosen at send time — inlined too
  scripts/build-mail.ts    runs maizzle build, checks the manifest, writes locales.ts
  scripts/codes-left.ts    parses the codes-left plural, writes codes-left.ts
  src/generated/           written by the build — committed
    mail.ts                MailEmails: each e-mail and its variables
    locales.ts             LOCALES and JanusMailLocale
    codes-left.ts          CODES_LEFT: the plural of the recovery codes left
    inline-mails.ts        INLINE_MAILS: every file of mails/ as a string — never committed
    inline-mails-brandable.ts  INLINE_MAILS_BRANDABLE: the same for mails-brandable/ — never committed, loaded lazily
```

## What `build:mail` does

1. `maizzle build` in `mail/`, with `productionConfig`: minified HTML, a
   text part for each e-mail, written to `../mails/`. Maizzle empties the
   folder first, so an e-mail removed leaves no file behind. Then
   `scripts/build-mail/plain-text.ts` tidies each text part of `mails/` and
   `mails-brandable/`: it drops the
   header's bare brand line and the kind badge's glyph line (visual only) and
   the "If the button does not work, open this link:" paragraph, which repeats
   a link the text already prints after the button's label. It reads the
   structure, not the wording, so a new locale needs nothing. The build throws, naming the file, when a tidied
   text no longer holds its e-mail's title (the HTML's `<h1>`).
2. `@softistx/mail-i18n` writes `mails/mail-manifest.json` and
   `src/generated/mail.ts` (`rendererTypes`), from the build.
3. `scripts/build-mail.ts` reads the manifest and **fails unless its
   format is one every `@softistx/mail` the peer admits reads** — see below —
   and **unless exactly the twenty e-mails were built**: a twenty-first from a new
   `@softistx/mail-presets`, or one missing, stops the build.
4. It writes `src/generated/locales.ts` from the manifest's locales, and
   `src/generated/codes-left.ts` — below — each only when its content
   changed.

Then `../../build.ts` builds `dist/`, as for every package.

## The plural of the codes left

The `recovery-code-used` e-mail says how many recovery codes are left, and
the count is only known at send time: the build cannot pick a plural branch
for it. `@softistx/mail-presets` 1.0 ships the sentence as a message the
template does not read, `recovery-code-used.codes-left` — an ICU plural on
`recoveryCodesLeft`, `=0`, `one` and `other` — for the sender to format.

`@softistx/mail-i18n`'s `createTranslator` formats it, but it is a
devDependency here, like the presets: nothing Maizzle reaches a consumer.
So `scripts/codes-left.ts` parses the message at this build, with
`@formatjs/icu-messageformat-parser` (the parser `@softistx/mail-i18n` uses,
pinned to its version), and writes its branches as data to
`src/generated/codes-left.ts`: each branch's text, with `null` where the
count goes. At send time, `src/codes-left.ts` picks the branch — an exact
one first, then `Intl.PluralRules`' category in the recipient's locale,
then `other` — and writes the count with `Intl.NumberFormat`.

- **The message is the build's**: `mail/locales/<locale>.json`'s
  `recovery-code-used.codes-left` when it overrides it, else the preset's.
- **Its shape is checked**: one cardinal plural on `recoveryCodesLeft`, with
  an `other` branch and no offset, holding only text and `#`. Anything else
  fails the build, naming the locale — the send could not format it (below).
- **It equals `createTranslator`**: `src/codes-left.spec.ts` formats every
  count from 0 to 1,100 in every built locale both ways, and
  `scripts/codes-left.spec.ts` holds the committed file equal to what the
  build writes.

The build's messages for the codes left:

| Message | Cause | Fix |
| --- | --- | --- |
| `build-mail: de has no recovery-code-used.codes-left — add it to mail/locales/de.json` | A built locale whose catalogue lacks the message | Add `recovery-code-used.codes-left` to `mail/locales/<locale>.json` |
| `build-mail: de's recovery-code-used.codes-left must be one plural on recoveryCodesLeft, with an other branch and no offset` | The message is not a single cardinal plural on that argument, lacks `other`, or has an `offset` | Write it as `{recoveryCodesLeft, plural, one {…} other {…}}` |
| `build-mail: de's recovery-code-used.codes-left holds something other than text and # in a branch` | A branch holds another argument, a nested plural or a tag | Keep each branch to text and `#` |

## The manifest's format keeps the peer honest

The package peers `@softistx/mail` at `>=1.5.0 <2`, so the build it ships must
be readable by `@softistx/mail` 1.5.0 — the peer's floor, which the package's
specs and its typecheck run on in the Floors job, on every CI run. The
manifest says which format it is in — `formatVersion`, its first key,
`MANIFEST_FORMAT` of the `@softistx/mail-i18n` that built it — and a renderer
reads every format up to its own.
`@softistx/mail` 1.5.0 reads up to format 2, `@softistx/mail-i18n` 1.3.0
writes format 2, and a manifest without the field is format 1.

`formatProblem` in `scripts/build-mail.ts` (spec'd beside it) fails the build
when:

| Message | Cause | Fix |
| --- | --- | --- |
| `build-mail: mails/mail-manifest.json is manifest format 2, where @softistx/mail-i18n writes 1 — a mails/ left by another build; run the build again` | `mails/` is not what this `@softistx/mail-i18n` wrote | Run `bun run build:mail` again |
| `build-mail: mails/mail-manifest.json is manifest format 3, and @softistx/mail 1.5.0, the peer's floor, reads up to 2 — raise the @softistx/mail peer's floor to the first version that reads it` | A new `@softistx/mail-i18n` writes a format the floor cannot read | Raise the peer's floor, then update `@softistx/mail` to it |

The format the peer reads is `MANIFEST_FORMAT` from `@softistx/mail/renderer`,
exported since 1.1.0, and the devDependency the build runs
on. The pattern is
`@softistx/mail-i18n`'s
[Shipping a build in a package](https://github.com/softistx/nxgt-mail/blob/develop/packages/mail-i18n/docs/guide/manifest.md#shipping-a-build-in-a-package).

## Two sets of e-mails

`bun run build:mail` runs Maizzle twice over one source and writes two sets:

- **Neutral**, `mails/` → `src/generated/inline-mails.ts`: the near-black
  button, as always. It is what an application without `brand.color` sends,
  and it stays in the bundle.
- **Brandable**, `mails-brandable/` → `src/generated/inline-mails-brandable.ts`:
  built with `brand.color: BRAND_COLOR_AT_SEND` and without the three neutral
  primary tokens (`color-primary`, `color-primary-dark`,
  `color-primary-foreground-dark`). Every colour a brand colour sets is a
  reserved `#f10d..` slot. It is a lazily loaded chunk (about 620 KB of
  inlined HTML more in the package), imported by the first send in a colour.

The switch is `JANUS_MAIL_BRANDABLE=1` in `mail/maizzle.config.ts`. The build
fails unless the two manifests hold the same e-mails and variables, unless the
neutral set holds no `#f10d`, and unless every HTML file of the brandable set
holds it. A future token derived from a colour slot would leak into the
neutral set; that last check is what catches it.

## Your colour per application

With `brand.color`, `src/mails.ts` takes the brandable set, `recolor`s every
`.html` file with `@softistx/mail/brand-color`, then resolves the optional
sections (`resolveFiles`) and renders. The files are recoloured once per colour and
the renderers cached by (colour, absent values), so the cost is paid once per
colour. At most 16 colours are kept, the least recently used going first: an
application has one, and a process that sends for many brands recolours again
after an eviction, at no cost but time. `recolor` is pure and
synchronous; the only asynchronous step is loading the chunk, which is why a
coloured default template answers a promise. The colour is lower-cased:
`#0F766E` and `#0f766e` are one renderer.

```ts
const mail = janusMail({ mailer, from, links, brand: { name: 'Acme', color: '#0f766e' } });
```

## The brand is a placeholder

`maizzle.config.ts` gives `ui()` the brand `{ name: '{{ brand }}' }`. Every
place `@softistx/mail-ui`'s layout and the presets write the brand's name — the
header, the body, the footer — holds the placeholder `{{ brand }}`, so the
manifest lists `brand` among each e-mail's variables, and the renderer
requires it and escapes it like any other value. That is why the brand is
text only: a URL or a logo must be absolute when `ui()` is called.

The build's check is the renderer's own: a variable left out of `render`
throws, so no e-mail can go out with `{{ brand }}` in it. The specs render
each e-mail in both locales and search every part for `{{`.

## The locales are the catalogues

`locales` is read from `mail/locales/*.json`, `en` first — the fallback
locale every other catalogue is checked against. The catalogues are `{}`:
the presets' messages are used as they are. A new file adds a locale, and
the build fails until it holds every message the presets use in `en` (see
`@softistx/mail-presets`'
[Another locale](https://github.com/softistx/nxgt-mail/blob/develop/packages/mail-presets/docs/guide/presets.md#another-locale)).

An override in a catalogue uses the presets' own key, in kebab-case since
`@softistx/mail-presets` 0.3.0, and nested, never dotted — `presets.link-expires`
is written:

```json
{ "presets": { "link-expires": "…" } }
```

`@softistx/mail-i18n` accepts a camelCase key too, so an override under a key from
before presets 0.3.0, such as `presets.linkExpires`, is a key of its own that
no preset reads. In both `en` and `fr`, it is ignored without an error, and
the preset's own text goes out instead. In one locale only, the build
refuses it — in `en` alone, as missing from
`fr`; in `fr` alone, as unknown to `en`:

```text
Error: i18n: fr: presets.linkExpires is missing — en, the fallback locale, has it
Error: i18n: fr: presets.linkExpires is not a key of en, the fallback locale
```

The presets'
[Upgrading](https://github.com/softistx/nxgt-mail/blob/develop/packages/mail-presets/docs/troubleshooting.md#upgrading)
entry lists every old and new key.

## Why the e-mails are inlined in `dist/`

`scripts/build-mail.ts` writes every file of `mails/` as a string into
`src/generated/inline-mails.ts`, which `src/mails.ts` imports, so the e-mails
travel inside the JavaScript. An application that bundles the package into its
own file (`bun build`, esbuild, Vite) takes them along, and needs no `mails/`
folder at run time; an earlier version resolved `new URL('../mails/',
import.meta.url)`, which a bundle moved.

The brand's logo and help link are **optional sections** of the built HTML
(`<!--nx:if logoUrl-->…<!--nx:end logoUrl-->`, `@softistx/mail-ui`'s marker
contract). `src/optional-sections.ts` resolves them before the renderer reads
the files: an absent value loses its `nx:if` sections, keeps its `nx:unless`
ones (the name as a wordmark), loses its line in the text part and its name in
the manifest's `variables` and `urlVariables`, and any `{{ name }}` left over
throws. `src/mails.ts` keeps one renderer per set of absent values, four at
most, created on first use. The markers are read with any white space after
their keyword, since the build's formatter wraps a long line inside a comment.

The first render hands the inlined files to `@softistx/mail`'s renderer from
memory, `createMailRenderer({ files })` (`@softistx/mail` 1.4.0 or later, so every version the peer allows); nothing
is written to disk.
`src/bundled.spec.ts` bundles a tiny entry with `bun build` and runs it.
`mails/` is no longer in `files`.

## What is committed

| Path | Committed | Why |
| --- | --- | --- |
| `mail/` | yes | The source of the build |
| `mails/` | no | Rebuilt by every build; inlined into `dist/`, not shipped |
| `src/generated/inline-mails.ts` | no | `mails/` as strings, rebuilt by every build |
| `mail/.maizzle/` | no | Maizzle's own generated files |
| the rest of `src/generated/` | yes | So the package type-checks without a Maizzle build. CI rebuilds it and runs `git diff --exit-code` on it: a stale copy fails. `generated/mail.ts`'s header says *never committed* — `@softistx/mail-i18n`'s advice to an application; this package commits it on purpose |

## See also

- `@softistx/mail-i18n`'s [manifest guide](https://github.com/softistx/nxgt-mail/blob/develop/packages/mail-i18n/docs/guide/manifest.md)
  — the manifest and `generated/mail.ts`.
- `@softistx/mail-ui`'s [plugin guide](https://github.com/softistx/nxgt-mail/blob/develop/packages/mail-ui/docs/guide/plugin.md)
  — `ui({ brand, theme })`.
