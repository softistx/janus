/**
 * The plugin under plugins/: the marketplace lists each plugin folder, the
 * manifest is valid, every skill and agent file names itself and says when to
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

describe('the marketplace', () => {
	test('lists every folder under plugins/, each with a manifest of the same name', () => {
		const market = readJson('.claude-plugin/marketplace.json');
		expect(market.name).toBe('nxgt-janus');
		expect(market.plugins).toEqual(
			PLUGINS.map((name) => ({ name, source: `./plugins/${name}` })),
		);
		for (const name of PLUGINS) {
			expect(readJson(`plugins/${name}/.claude-plugin/plugin.json`).name).toBe(
				name,
			);
		}
	});

	test('plugin.json has a version, a description and an author', () => {
		for (const name of PLUGINS) {
			const manifest = readJson(`plugins/${name}/.claude-plugin/plugin.json`);
			expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
			expect(manifest.description.length).toBeGreaterThan(40);
			expect(manifest.author.name).toBe('softistx');
		}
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
