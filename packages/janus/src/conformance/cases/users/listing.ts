import { mintId } from '../../../ids/id';
import { equal, ok } from '../../assert';
import { userRecord } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'users';

/** How the users of one type are paged. */
export const userListingCases: readonly ConformanceCase[] = [
	{
		id: 'users.pagination',
		group,
		name: 'pages 25 users of one type by 10 in ascending id order, with no gap, no repeat and no other type, and ends on a null cursor',
		async run({ stores }) {
			const records = Array.from({ length: 25 }, () => userRecord());
			const others = Array.from({ length: 5 }, () =>
				userRecord({ type: 'staff' }),
			);
			// Written newest first, and interleaved with another type, so neither
			// insertion order nor the whole collection is the answer.
			for (const [index, record] of [...records].reverse().entries()) {
				await stores.users.insertUser(record);
				const other = others[index];
				if (other !== undefined) await stores.users.insertUser(other);
			}
			const expected = records.map((record) => record.id).sort();

			const seen: string[] = [];
			const sizes: number[] = [];
			let after: string | null = null;
			for (let page = 0; page < 10; page += 1) {
				const answer = await stores.users.listUsers({
					type: 'user',
					after,
					limit: 10,
				});
				seen.push(...answer.items.map((item) => item.id));
				sizes.push(answer.items.length);
				after = answer.nextCursor;
				if (after === null) break;
			}

			equal(sizes, [10, 10, 5], 'listUsers: page sizes for 25 users by 10');
			equal(
				seen,
				expected,
				'listUsers: every id of the type once, in ascending order',
			);

			// The cursor need not name a stored user.
			const between = await stores.users.listUsers({
				type: 'user',
				after: '00000000-0000-7000-8000-000000000000',
				limit: 3,
			});
			ok(
				between.items[0]?.id === expected[0],
				'listUsers: a cursor naming no stored user should start after it, not fail',
			);
		},
	},
	{
		id: 'users.loginPrefix',
		group,
		name: 'lists and counts only the users of the type holding a login that starts with the prefix, byte for byte, with no gap or repeat across pages',
		async run({ stores }) {
			const stamp = mintId();
			const mine = `pfx-${stamp}`;
			const named = (login: string, overrides = {}) =>
				userRecord({ logins: [login], ...overrides });
			const matching = [
				named(`${mine}-a@example.test`),
				named(`${mine}-b@example.test`),
				named(`${mine}-c@example.test`),
			];
			const recordsOf = [
				...matching,
				// Same prefix, another type: never listed, never counted.
				named(`${mine}-staff@example.test`, { type: 'staff' }),
				// Another prefix.
				named(`other-${stamp}@example.test`),
				// Not at the start: a prefix is not a substring.
				named(`x-${mine}@example.test`),
				// Case is the core's to fold: the store compares bytes.
				named(`${mine.toUpperCase()}-upper@example.test`),
			];
			// A second login of the user counts, as any of a user's logins does.
			const twoLogins = named(`zz-${stamp}@example.test`);
			const withOther = {
				...twoLogins,
				logins: [`zz-${stamp}@example.test`, `${mine}-second@example.test`],
			};
			for (const record of [...recordsOf, withOther]) {
				await stores.users.insertUser(record);
			}
			const expected = [...matching, withOther].map((r) => r.id).sort();

			const seen: string[] = [];
			let after: string | null = null;
			for (let page = 0; page < 10; page += 1) {
				const answer = await stores.users.listUsers({
					type: 'user',
					loginPrefix: mine,
					after,
					limit: 2,
				});
				seen.push(...answer.items.map((item) => item.id));
				after = answer.nextCursor;
				if (after === null) break;
			}
			equal(
				seen,
				expected,
				'listUsers: a loginPrefix should list the users of the type with a login starting with it, in id order across pages',
			);
			equal(
				await stores.users.countUsers({ type: 'user', loginPrefix: mine }),
				expected.length,
				'countUsers: a loginPrefix should count what listUsers lists',
			);
			equal(
				await stores.users.countUsers({
					type: 'staff',
					loginPrefix: mine,
				}),
				1,
				'countUsers: the type is part of the filter',
			);
			equal(
				await stores.users.countUsers({
					type: 'user',
					loginPrefix: `${mine}-zzz`,
				}),
				0,
				'countUsers: no match should answer 0',
			);
			ok(
				(await stores.users.countUsers({ type: 'user' })) >=
					recordsOf.length - 1,
				'countUsers: without a prefix, every user of the type is counted',
			);
		},
	},
	{
		id: 'users.loginPrefix.literal',
		group,
		name: 'treats the prefix as text: ".", "+", "%", "_", "\\" and "*" match themselves and nothing else',
		async run({ stores }) {
			const stamp = mintId();
			const base = `lit-${stamp}`;
			const holders = {
				dot: `${base}.a@example.test`,
				plus: `${base}+a@example.test`,
				percent: `${base}%a@example.test`,
				underscore: `${base}_a@example.test`,
				backslash: `${base}\\a@example.test`,
				star: `${base}*a@example.test`,
				bang: `${base}!a@example.test`,
				paren: `${base}(a@example.test`,
				// What a pattern reading these as wildcards would match too.
				anyChar: `${base}Xa@example.test`,
				dashed: `${base}-a@example.test`,
			};
			const byName = new Map<string, string>();
			for (const [name, login] of Object.entries(holders)) {
				const record = userRecord({ logins: [login] });
				byName.set(name, record.id);
				await stores.users.insertUser(record);
			}

			for (const [name, symbol] of [
				['dot', '.'],
				['plus', '+'],
				['percent', '%'],
				['underscore', '_'],
				['backslash', '\\'],
				['star', '*'],
				['bang', '!'],
				['paren', '('],
			] as const) {
				const answer = await stores.users.listUsers({
					type: 'user',
					loginPrefix: `${base}${symbol}`,
					after: null,
					limit: 10,
				});
				equal(
					answer.items.map((item) => item.id),
					[byName.get(name)],
					`listUsers: the prefix "${symbol}" should match only its own login`,
				);
				equal(
					await stores.users.countUsers({
						type: 'user',
						loginPrefix: `${base}${symbol}`,
					}),
					1,
					`countUsers: the prefix "${symbol}" should count only its own login`,
				);
			}
		},
	},
	{
		id: 'users.namePrefix',
		group,
		name: 'lists and counts only the users of the type whose name key starts with the prefix, byte for byte, combined with a loginPrefix, with no gap or repeat across pages',
		async run({ stores }) {
			const stamp = mintId();
			const mine = `nm-${stamp}`;
			const named = (nameKey: string | undefined, overrides = {}) =>
				userRecord({
					...(nameKey === undefined ? {} : { nameKey }),
					...overrides,
				});
			const matching = [
				named(`${mine} a`),
				named(`${mine} b`),
				named(`${mine} c`),
			];
			const withLogin = named(`${mine} d`, {
				logins: [`pair-${stamp}@example.test`],
			});
			for (const record of [
				...matching,
				withLogin,
				// Another type: never listed, never counted.
				named(`${mine} staff`, { type: 'staff' }),
				// Not at the start: a prefix is not a substring.
				named(`x ${mine}`),
				// No name key: never matches.
				named(undefined),
				// Case is the core's to fold: the store compares bytes.
				named(mine.toUpperCase()),
			]) {
				await stores.users.insertUser(record);
			}
			const expected = [...matching, withLogin].map((r) => r.id).sort();

			const seen: string[] = [];
			let after: string | null = null;
			for (let page = 0; page < 10; page += 1) {
				const answer = await stores.users.listUsers({
					type: 'user',
					namePrefix: mine,
					after,
					limit: 2,
				});
				seen.push(...answer.items.map((item) => item.id));
				after = answer.nextCursor;
				if (after === null) break;
			}
			equal(
				seen,
				expected,
				'listUsers: a namePrefix should list the users of the type whose name key starts with it, in id order across pages',
			);
			equal(
				await stores.users.countUsers({ type: 'user', namePrefix: mine }),
				expected.length,
				'countUsers: a namePrefix should count what listUsers lists',
			);
			equal(
				await stores.users.countUsers({ type: 'staff', namePrefix: mine }),
				1,
				'countUsers: the type is part of the filter',
			);
			equal(
				await stores.users.countUsers({
					type: 'user',
					namePrefix: `${mine} zzz`,
				}),
				0,
				'countUsers: no match should answer 0',
			);
			const both = await stores.users.listUsers({
				type: 'user',
				namePrefix: mine,
				loginPrefix: `pair-${stamp}`,
				after: null,
				limit: 10,
			});
			equal(
				both.items.map((item) => item.id),
				[withLogin.id],
				'listUsers: a namePrefix and a loginPrefix should both hold',
			);
			equal(
				await stores.users.countUsers({
					type: 'user',
					namePrefix: mine,
					loginPrefix: `pair-${stamp}`,
				}),
				1,
				'countUsers: a namePrefix and a loginPrefix should both hold',
			);
		},
	},
	{
		id: 'users.search',
		group,
		name: 'lists and counts only the users of the type where every folded word occurs anywhere inside a login or the name key, in any order, accents ignored, combined with a loginPrefix',
		async run({ stores }) {
			const stamp = mintId().replaceAll('-', '').toLowerCase();
			const key = `qz${stamp.slice(-10)}`;
			const person = (nameKey: string | undefined, overrides = {}) =>
				userRecord({
					...(nameKey === undefined ? {} : { nameKey }),
					...overrides,
				});
			const infix = person(`ada ${key}lace`);
			const reversed = person(`${key}son ada`);
			const accented = person(`élodie ${key}`);
			const ligature = person(`cœur ${key}`);
			const byLogin = person(undefined, {
				logins: [`${key}.dupont@example.test`],
			});
			const both = person(`marie ${key}`, {
				logins: [`m${key}@example.test`],
			});
			for (const record of [
				infix,
				reversed,
				accented,
				ligature,
				byLogin,
				both,
				// Another type: never listed, never counted.
				person(`ada ${key}`, { type: 'staff' }),
				// Only one of the two words.
				person(`ada ${key.slice(0, 6)}`),
			]) {
				await stores.users.insertUser(record);
			}
			const find = async (search: readonly string[], extra = {}) =>
				(
					await stores.users.listUsers({
						type: 'user',
						search,
						after: null,
						limit: 20,
						...extra,
					})
				).items
					.map((item) => item.id)
					.sort();
			const ids = (...records: { id: string }[]) =>
				records.map((record) => record.id).sort();

			equal(
				await find([`${key.slice(2, 9)}`]),
				ids(infix, reversed, accented, ligature, byLogin, both),
				'listUsers: a word should match anywhere inside the name key or a login',
			);
			equal(
				await find(['ada', `${key}`]),
				ids(infix, reversed),
				'listUsers: every word should occur, in any order',
			);
			equal(
				await find(['lace', 'ada', key]),
				ids(infix),
				'listUsers: the words should not have to follow the order of the name',
			);
			equal(
				await find(['elodie', key]),
				ids(accented),
				'listUsers: a folded word should match an accented name',
			);
			equal(
				await find(['coeur', key]),
				ids(ligature),
				'listUsers: oe should match the ligature',
			);
			equal(
				await find(['durand']),
				[],
				'listUsers: a word that is not here should match nobody',
			);
			equal(
				await find([`${key}.dupont`, 'example']),
				ids(byLogin),
				'listUsers: a word should match inside a login',
			);
			equal(
				await find(['marie', `m${key}`]),
				ids(both),
				'listUsers: a word may match the name and another the login',
			);
			equal(
				await find([key], { loginPrefix: `m${key}` }),
				ids(both),
				'listUsers: a search and a loginPrefix should both hold',
			);
			equal(
				await stores.users.countUsers({
					type: 'user',
					search: ['ada', key],
				}),
				2,
				'countUsers: a search should count what listUsers lists',
			);
			equal(
				await stores.users.countUsers({ type: 'staff', search: ['ada', key] }),
				1,
				'countUsers: the type is part of the filter',
			);
			const first = await stores.users.listUsers({
				type: 'user',
				search: [key],
				after: null,
				limit: 4,
			});
			const second = await stores.users.listUsers({
				type: 'user',
				search: [key],
				after: first.nextCursor,
				limit: 4,
			});
			equal(
				[...first.items, ...second.items].length,
				6,
				'listUsers: a search should page with no gap or repeat',
			);
		},
	},
	{
		id: 'users.search.literal',
		group,
		name: 'treats a searched word as text: ".", "+", "%", "_", "\\", "*", "(" and "[" match themselves and nothing else',
		async run({ stores }) {
			const stamp = mintId().replaceAll('-', '').toLowerCase();
			const base = `lt${stamp.slice(-10)}`;
			const symbols = ['.', '+', '%', '_', '\\', '*', '(', '[', '|', '$'];
			const byName = new Map<string, string>();
			for (const symbol of symbols) {
				const record = userRecord({
					nameKey: `x ${base}${symbol}a y`,
				});
				byName.set(symbol, record.id);
				await stores.users.insertUser(record);
			}
			// What a pattern reading the symbols as wildcards would match too.
			await stores.users.insertUser(userRecord({ nameKey: `x ${base}Xa y` }));
			await stores.users.insertUser(userRecord({ nameKey: `x ${base}a y` }));

			for (const symbol of symbols) {
				const answer = await stores.users.listUsers({
					type: 'user',
					search: [`${base}${symbol}a`],
					after: null,
					limit: 20,
				});
				equal(
					answer.items.map((item) => item.id),
					[byName.get(symbol)],
					`listUsers: the word with "${symbol}" should match only its own text`,
				);
				equal(
					await stores.users.countUsers({
						type: 'user',
						search: [`${base}${symbol}a`],
					}),
					1,
					`countUsers: the word with "${symbol}" should count only its own text`,
				);
			}
		},
	},
	{
		id: 'users.namePrefix.literal',
		group,
		name: 'treats the name prefix as text: ".", "+", "%", "_", "\\" and "*" match themselves and nothing else',
		async run({ stores }) {
			const base = `ln-${mintId()}`;
			const holders = [
				['.', `${base}.a`],
				['+', `${base}+a`],
				['%', `${base}%a`],
				['_', `${base}_a`],
				['\\', `${base}\\a`],
				['*', `${base}*a`],
				// What a pattern reading these as wildcards would match too.
				['X', `${base}Xa`],
				['-', `${base}-a`],
			] as const;
			const ids = new Map<string, string>();
			for (const [symbol, nameKey] of holders) {
				const record = userRecord({ nameKey });
				ids.set(symbol, record.id);
				await stores.users.insertUser(record);
			}

			for (const symbol of ['.', '+', '%', '_', '\\', '*']) {
				const answer = await stores.users.listUsers({
					type: 'user',
					namePrefix: `${base}${symbol}`,
					after: null,
					limit: 10,
				});
				equal(
					answer.items.map((item) => item.id),
					[ids.get(symbol)],
					`listUsers: the name prefix "${symbol}" should match only its own name`,
				);
				equal(
					await stores.users.countUsers({
						type: 'user',
						namePrefix: `${base}${symbol}`,
					}),
					1,
					`countUsers: the name prefix "${symbol}" should count only its own name`,
				);
			}
		},
	},
];
