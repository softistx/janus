import { describe, expect, it } from 'bun:test';
import { setup } from '../../../test/auth';
import { rejection } from '../../../test/rejection';

const people = [
	{ email: 'martin@example.test', name: 'Ada Lovelace' },
	{ email: 'bob@acme-corp.test', name: 'Élodie Dupont' },
	{ email: 'cy@example.test', name: 'Cœur  d’Alene' },
	{ email: 'dee@example.test', name: 'A.B. Tester' },
];

async function seed(auth: ReturnType<typeof setup>['auth']) {
	for (const person of people) await auth.create(person);
}

const namesOf = (page: { items: readonly { name: string }[] }) =>
	page.items.map((user) => user.name).sort();

describe('list and count with a search', () => {
	it('matches a fragment anywhere inside the name or the login', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(namesOf(await auth.list({ search: 'ovel' }))).toEqual([
			'Ada Lovelace',
		]);
		// Inside a login: the start, the middle and the domain.
		expect(await auth.count({ search: 'artin' })).toBe(1);
		expect(await auth.count({ search: 'acme' })).toBe(1);
		expect(await auth.count({ search: 'example' })).toBe(3);
	});

	it('ANDs the words, in any order, each inside the login or the name', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(namesOf(await auth.list({ search: 'lace ada' }))).toEqual([
			'Ada Lovelace',
		]);
		// One word in the name, another in the login.
		expect(await auth.count({ search: 'love martin' })).toBe(1);
		expect(await auth.count({ search: 'ada bob' })).toBe(0);
	});

	it('folds accents, case and ligatures on both sides', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(namesOf(await auth.list({ search: 'ELODIE' }))).toEqual([
			'Élodie Dupont',
		]);
		expect(await auth.count({ search: 'élodie' })).toBe(1);
		expect(await auth.count({ search: 'coeur' })).toBe(1);
		expect(await auth.count({ search: 'cœur' })).toBe(1);
		expect(await auth.count({ search: 'ﬁ' })).toBe(0);
	});

	it('takes the words as text: "." and "*" match themselves', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(namesOf(await auth.list({ search: 'a.b.' }))).toEqual([
			'A.B. Tester',
		]);
		expect(await auth.count({ search: '.*' })).toBe(0);
		expect(await auth.count({ search: '(' })).toBe(0);
	});

	it('keeps the first 4 words, and counts what it lists', async () => {
		const { auth } = setup();
		await seed(auth);

		// The fifth word, which nobody holds, is ignored.
		expect(await auth.count({ search: 'ada love martin test zzzz' })).toBe(1);
		expect(await auth.count({ search: 'zzzz ada love martin test' })).toBe(0);
		const page = await auth.list({ search: 'example', limit: 2 });
		expect(page.items).toHaveLength(2);
		expect(page.nextCursor).not.toBeNull();
	});

	it('combines with emailPrefix and namePrefix: all must hold', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(await auth.count({ search: 'example', emailPrefix: 'martin' })).toBe(
			1,
		);
		expect(await auth.count({ search: 'example', namePrefix: 'ada' })).toBe(1);
		expect(await auth.count({ search: 'acme', namePrefix: 'ada' })).toBe(0);
	});

	it('lists everyone with no search or a blank one, and nobody for one no store can hold', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(await auth.count({ search: '   ' })).toBe(4);
		expect((await auth.list({ search: '' })).items).toHaveLength(4);
		expect(await auth.count({ search: 'a\u0000' })).toBe(0);
		expect(await rejection(auth.list({ search: 1 } as never))).toBeInstanceOf(
			TypeError,
		);
	});
});
