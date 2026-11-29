/**
 * The plugin under plugins/: each plugin folder has a valid manifest (no
 * version: plugins follow commits), every skill and agent file names itself and says when to
 * use it, and the committed package index is what the generator answers now.
 */

import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildIndex, INDEX_PATH, packageFolders } from './plugin-index';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const readJson = (path: string) => JSON.parse(read(path));
const PLUGINS = readdirSync(join(ROOT, 'plugins'));

/** The frontmatter of a markdown file, as `key: value` pairs (folded `>-` joined). */
const frontmatter = (path: string): Record<string, string> => {
	const match = /^---\n([\s\S]*?)\n---\n/.exec(read(path));
	expect(match, `${path} has no frontmatter`).not.toBeNull();
	const fields: Record<string, string> = {};
	let key = '';
	for (const line of (match as RegExpExecArray)[1]?.split('\n') ?? []) {
		const field = /^([a-z-]+):\s*(.*)$/.exec(line);
		if (field) {
			key = field[1] as string;
			fields[key] = (field[2] ?? '').replace(/^>-?$/, '').trim();
		} else if (key) {
			fields[key] = `${fields[key]} ${line.trim()}`.trim();
		}
	}
	return fields;
};

const markdownUnder = (dir: string): string[] =>
	existsSync(join(ROOT, dir))
		? readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) =>
				entry.isDirectory()
					? markdownUnder(`${dir}/${entry.name}`)
					: entry.name.endsWith('.md')
						? [`${dir}/${entry.name}`]
						: [],
			)
		: [];

describe('the manifests', () => {
	test('each plugin.json is named janus (the folder keeps the repository name) and has no version', () => {
		for (const name of PLUGINS) {
			const manifest = readJson(`plugins/${name}/.claude-plugin/plugin.json`);
			expect(manifest.name).toBe('janus');
			expect(manifest).not.toHaveProperty('version');
		}
	});

	test('plugin.json has a description and an author', () => {
		for (const name of PLUGINS) {
			const manifest = readJson(`plugins/${name}/.claude-plugin/plugin.json`);
			expect(manifest.description.length).toBeGreaterThan(40);
			expect(manifest.author.name).toBe('softistx');
		}
	});

	test('the repository is not a marketplace', () => {
		expect(existsSync(join(ROOT, '.claude-plugin/marketplace.json'))).toBe(
			false,
		);
	});
});

describe('skills and agents', () => {
	for (const name of PLUGINS) {
		const files = [
			...markdownUnder(`plugins/${name}/agents`),
			...markdownUnder(`plugins/${name}/skills`).filter((file) =>
				file.endsWith('/SKILL.md'),
			),
		];
		test(`${name} has at least one skill and one agent`, () => {
			expect(files.some((f) => f.endsWith('/SKILL.md'))).toBe(true);
			expect(files.some((f) => f.includes('/agents/'))).toBe(true);
		});
		for (const file of files) {
			test(`${file} has a name and a description`, () => {
				const fields = frontmatter(file);
				expect(fields['name']).toMatch(/^[a-z][a-z-]*$/);
				expect(fields['description']?.length).toBeGreaterThan(40);
			});
		}
	}
});

describe('the package index', () => {
	test('equals what plugin-index.ts generates now (run `bun run plugins:index`)', () => {
		expect(read(INDEX_PATH)).toBe(buildIndex());
	});

	test('is marked as generated at its top', () => {
		expect(read(INDEX_PATH).startsWith('<!-- GENERATED')).toBe(true);
	});

	test('lists every package under packages/', () => {
		const index = read(INDEX_PATH);
		for (const folder of packageFolders()) {
			const { name } = readJson(`packages/${folder}/package.json`);
			expect(name).toStartWith('@softistx/janus');
			expect(index).toContain(`## ${name}\n`);
		}
	});
});

/** Lowercase names of private apps no plugin file may carry. Clavix is a public product and is not listed. */
const PRIVATE_APPS: readonly string[] = [];

describe('the skill and the agents', () => {
	const skillPath = 'plugins/nxgt-janus/skills/use-nxgt-janus/SKILL.md';

	test('SKILL.md names every package under packages/', () => {
		const skill = read(skillPath);
		for (const folder of packageFolders()) {
			const { name } = readJson(`packages/${folder}/package.json`);
			expect(skill, name).toContain(name);
		}
	});

	test('no file under plugins/ names a private app', () => {
		const files = markdownUnder('plugins').concat(
			PLUGINS.map((name) => `plugins/${name}/.claude-plugin/plugin.json`),
		);
		for (const file of files) {
			for (const name of PRIVATE_APPS) {
				expect(read(file).toLowerCase(), file).not.toContain(name);
			}
		}
	});

	test("an agent's skills: frontmatter resolves to a skill of the plugin", () => {
		for (const file of markdownUnder('plugins/nxgt-janus/agents')) {
			const block = /^skills:\n((?:\s+- .*\n)+)/m.exec(read(file));
			for (const line of block?.[1]?.trim().split('\n') ?? []) {
				const [plugin, skill] = line
					.replace(/^\s*- /, '')
					.trim()
					.split(':');
				expect(plugin).toBe('janus');
				expect(
					existsSync(join(ROOT, `plugins/nxgt-janus/skills/${skill}/SKILL.md`)),
					`${file}: ${line}`,
				).toBe(true);
			}
		}
	});

	test('the README #traps links resolve to a Traps heading', () => {
		const links = [
			...read(skillPath).matchAll(
				/\(https:\/\/github\.com\/softistx\/janus\/blob\/develop\/(packages\/[^)#]+)#traps\)/g,
			),
		];
		expect(links.length).toBeGreaterThan(0);
		for (const [, path] of links) {
			expect(existsSync(join(ROOT, path as string)), path).toBe(true);
			expect(read(path as string), path).toMatch(/^## Traps\b/m);
		}
	});

	test('the relative node_modules doc paths exist in the packages', () => {
		const paths = [
			...read(skillPath).matchAll(/node_modules\/@softistx\/([a-z-]+)\/(\S+)/g),
		].filter(([, pkg]) => pkg !== undefined);
		for (const [, pkg, rest] of paths) {
			const target = (rest as string).replace(/[`,.;)]+$/, '');
			expect(
				existsSync(join(ROOT, 'packages', pkg as string, target)),
				`${pkg}/${target}`,
			).toBe(true);
		}
	});
});
