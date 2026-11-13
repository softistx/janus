import { describe, expect, it } from 'bun:test';
import { setup } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import type { JanusError } from '../../errors/janus-error';

async function seed(auth: ReturnType<typeof setup>['auth']) {
	const emails = [
		'Ada@example.test',
		'adam@example.test',
		'a.b+tag@example.test',
		'axb@example.test',
		'bob@example.test',
	];
	for (const email of emails) {
		await auth.create({ email, name: email });
	}
}

const emailsOf = (page: { items: readonly { email: string }[] }) =>
	page.items.map((user) => user.email.toLowerCase()).sort();

describe('list and count with an emailPrefix', () => {
	it('keeps the users whose e-mail starts with the prefix, whatever the case of either', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(emailsOf(await auth.list({ emailPrefix: 'AD' }))).toEqual([
			'ada@example.test',
			'adam@example.test',
		]);
		expect(await auth.count({ emailPrefix: ' aD ' })).toBe(2);
	});

	it('takes the prefix as text: "." and "+" match themselves', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(emailsOf(await auth.list({ emailPrefix: 'a.' }))).toEqual([
			'a.b+tag@example.test',
		]);
		expect(emailsOf(await auth.list({ emailPrefix: 'a.b+' }))).toEqual([
			'a.b+tag@example.test',
		]);
		expect(await auth.count({ emailPrefix: 'a.b+' })).toBe(1);
		expect(await auth.count({ emailPrefix: '.*' })).toBe(0);
	});

	it('pages a filtered list without gap or repeat, and counts what it lists', async () => {
		const { auth } = setup();
		await seed(auth);

		const first = await auth.list({ emailPrefix: 'a', limit: 2 });
		const second = await auth.list({
			emailPrefix: 'a',
			after: first.nextCursor,
			limit: 2,
		});

		expect(first.items).toHaveLength(2);
		expect(second.items).toHaveLength(2);
		expect(second.nextCursor).toBeNull();
		expect(await auth.count({ emailPrefix: 'a' })).toBe(4);
	});

	it('lists and counts everyone with no prefix, or one that is blank', async () => {
		const { auth } = setup();
		await seed(auth);

		expect(await auth.count()).toBe(5);
		expect(await auth.count({})).toBe(5);
		expect(await auth.count({ emailPrefix: '  ' })).toBe(5);
		expect((await auth.list({ emailPrefix: '' })).items).toHaveLength(5);
	});

	it('answers nothing for a prefix no user can hold, without reaching the store', async () => {
		const { auth } = setup();
		await seed(auth);

		expect((await auth.list({ emailPrefix: 'a\u0000' })).items).toEqual([]);
		expect(await auth.count({ emailPrefix: '\ud800' })).toBe(0);
	});

	it('refuses a prefix that is no string', async () => {
		const { auth } = setup();

		expect(
			await rejection(auth.list({ emailPrefix: 1 } as never)),
		).toBeInstanceOf(TypeError);
		expect(
			(
				(await rejection(
					auth.list({ after: 'nope', emailPrefix: 'a' }),
				)) as JanusError
			).code,
		).toBe('INVALID_CURSOR');
	});
});
