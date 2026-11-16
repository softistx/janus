import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher, setup } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import type { JanusError } from '../../errors/janus-error';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

const people = [
	{ email: 'a1@example.test', name: 'Ada Lovelace' },
	{ email: 'a2@example.test', name: 'adam   Smith' },
	{ email: 'a.b@example.test', name: 'A.B. Tester' },
	{ email: 'bob@example.test', name: 'Bob Adams' },
	{ email: 'cy@example.test', name: 'Cy' },
];

async function seed(auth: ReturnType<typeof setup>['auth']) {
	for (const person of people) await auth.create(person);
}

const namesOf = (page: { items: readonly { name: string }[] }) =>
	page.items.map((user) => user.name).sort();

describe('list and count with a namePrefix', () => {
	it('keeps the users whose display name starts with the prefix, whatever the case of either', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(namesOf(await auth.list({ namePrefix: 'AD' }))).toEqual([
			'Ada Lovelace',
			'adam   Smith',
		]);
		expect(await auth.count({ namePrefix: ' aD ' })).toBe(2);
		// A prefix is not a substring.
		expect(await auth.count({ namePrefix: 'adams' })).toBe(0);
	});

	it('folds runs of spaces, in the prefix as in the name', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(await auth.count({ namePrefix: 'adam smi' })).toBe(1);
		expect(await auth.count({ namePrefix: 'adam    s' })).toBe(1);
	});

	it('takes the prefix as text: "." matches itself', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(namesOf(await auth.list({ namePrefix: 'a.' }))).toEqual([
			'A.B. Tester',
		]);
		expect(await auth.count({ namePrefix: '.*' })).toBe(0);
	});

	it('pages a filtered list without gap or repeat, and counts what it lists', async () => {
		const { auth } = setup();
		await seed(auth);

		const first = await auth.list({ namePrefix: 'a', limit: 2 });
		const second = await auth.list({
			namePrefix: 'a',
			after: first.nextCursor,
			limit: 2,
		});

		expect(first.items).toHaveLength(2);
		expect(second.items).toHaveLength(1);
		expect(second.nextCursor).toBeNull();
		expect(await auth.count({ namePrefix: 'a' })).toBe(3);
	});

	it('combines with emailPrefix: both must hold', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(
			namesOf(await auth.list({ namePrefix: 'a', emailPrefix: 'a1' })),
		).toEqual(['Ada Lovelace']);
		expect(await auth.count({ namePrefix: 'a', emailPrefix: 'bob' })).toBe(0);
	});

	it('follows the name through an update', async () => {
		const { auth } = setup();
		await seed(auth);
		const cy = (await auth.list({ namePrefix: 'cy' })).items[0];
		if (cy === undefined) throw new Error('cy should be listed');

		await auth.update(cy, { name: 'Zed' });

		expect(await auth.count({ namePrefix: 'cy' })).toBe(0);
		expect(await auth.count({ namePrefix: 'z' })).toBe(1);
	});

	it('lists and counts everyone with no prefix, or one that is blank', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(await auth.count({ namePrefix: '  ' })).toBe(5);
		expect((await auth.list({ namePrefix: '' })).items).toHaveLength(5);
	});

	it('answers nothing for a prefix no user can hold, without reaching the store', async () => {
		const { auth } = setup();
		await seed(auth);

		expect((await auth.list({ namePrefix: 'a\u0000' })).items).toEqual([]);
		expect(await auth.count({ namePrefix: '\ud800' })).toBe(0);
	});

	it('refuses a prefix that is no string, and a bad cursor', async () => {
		const { auth } = setup();

		expect(
			await rejection(auth.list({ namePrefix: 1 } as never)),
		).toBeInstanceOf(TypeError);
		expect(
			(
				(await rejection(
					auth.list({ after: 'nope', namePrefix: 'a' }),
				)) as JanusError
			).code,
		).toBe('INVALID_CURSOR');
	});

	it('reads the field the type names with `displayName`', async () => {
		const auth = janus({
			user: z.strictObject({ email: z.email(), fullName: z.string() }),
			displayName: 'fullName',
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher,
		});
		await auth.create({ email: 'g@example.test', fullName: 'Grace Hopper' });

		expect(await auth.count({ namePrefix: 'GRA' })).toBe(1);
	});
});
