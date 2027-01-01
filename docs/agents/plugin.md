# The plugin for apps

### The plugin for apps: changed in the same pull request

`plugins/nxgt-janus` serves the applications that *use* the packages, not the
work on this repository. It holds the skill `use-nxgt-janus` (the index: which
package for which need, the peers, the contract, the traps), its generated
`references/packages.md`, and the agent `nxgt-janus-upgrade-assistant` (upgrades an app from the
CHANGELOG); the skill's wiring path is the one copy of how to wire janus. An app installs it from the softistx/plugins catalogue
(`/plugin marketplace add softistx/plugins`, then
`/plugin install janus@softistx-plugins`) with autoUpdate; the repository is
public. The plugin has no `version`: it follows
the commits. Its skill and index point at the shipped README and docs and copy
nothing. The index is regenerated with `bun run plugins:index`, and the spec
fails when it is stale.

**The rule: a PR that changes a package's public surface (an API, an export, a
peer, an error or a trap) updates its docs and this plugin in the same PR.**

- The skill **points at the docs the packages ship**
  (`node_modules/@softistx/<pkg>/README.md`, `docs/…`) and never copies them. A
  change to a package or to a page of its `docs/` is followed by
  `bun run plugins:index`, which regenerates `references/packages.md`;
  `scripts/plugin-manifests.spec.ts` fails when it is stale.
- A new package, subpath or peer is a row of the skill's table and peer list; a
  new or changed trap is a line of its Traps section, linked to the README.
- A breaking change is a step the `nxgt-janus-upgrade-assistant` agent can find in the
  package's CHANGELOG and troubleshooting page.
- The plugin names no application and no `@nxgt/*` package, and carries no
  `version` in `plugin.json`.
