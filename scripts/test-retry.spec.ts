import { expect, test } from 'bun:test';
import type { Node } from './affected';
import { dependencyOrder, failed, summary } from './test-retry-lib';

const node = (name: string, needs: string[] = []): Node => ({
	name,
	dir: `/x/${name}`,
	needs,
});

test('a package runs after the siblings it needs, and outside names are ignored', () => {
	const order = dependencyOrder([
		node('a-kit', ['b-core', 'hono']),
		node('b-core'),
		node('c-mongo', ['b-core']),
	]);
	expect(order.map((n) => n.name)).toEqual(['b-core', 'a-kit', 'c-mongo']);
});

test('a dependency cycle does not loop', () => {
	const order = dependencyOrder([node('a', ['b']), node('b', ['a'])]);
	expect(order.map((n) => n.name).sort()).toEqual(['a', 'b']);
});

test('only a package that failed twice fails the job', () => {
	expect(failed([{ name: 'a', first: true }])).toBe(false);
	expect(failed([{ name: 'a', first: false, retry: true }])).toBe(false);
	expect(
		failed([
			{ name: 'a', first: true },
			{ name: 'b', first: false, retry: false },
		]),
	).toBe(true);
});

test('the summary names a retry and warns, and stays quiet when all passed', () => {
	expect(summary([{ name: 'a', first: true }])).toEqual([
		'All 1 packages passed on the first run.',
	]);
	const lines = summary([
		{ name: 'a', first: false, retry: true },
		{ name: 'b', first: false, retry: false },
	]);
	expect(lines[0]).toBe('a: passed on retry');
	expect(lines[1]).toStartWith('::warning');
	expect(lines).toContain('b: failed twice');
});
