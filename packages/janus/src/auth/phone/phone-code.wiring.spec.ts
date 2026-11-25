import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { rejection } from '../../../test/rejection';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

const schema = z.object({ phone: z.string() });

describe('janus({ phone })', () => {
	it('refuses a phone field that is no field name, or one janus sets', () => {
		expect(() =>
			janus({
				user: schema,
				// @ts-expect-error — not a field of the schema
				phone: 'phone number',
				store: createMemoryStores(),
			}),
		).toThrow(TypeError);
		expect(() =>
			janus({
				user: schema,
				// @ts-expect-error — not a field of the schema
				phone: { field: 'emailVerified' },
				store: createMemoryStores(),
			}),
		).toThrow('janus: phone: "emailVerified" is a field janus sets itself');
	});

	it('refuses a signUp that is not a boolean', () => {
		expect(() =>
			janus({
				user: schema,
				// @ts-expect-error — signUp is a boolean
				phone: { field: 'phone', signUp: 'yes' },
				store: createMemoryStores(),
			}),
		).toThrow('janus: phone.signUp must be a boolean');
	});

	it('refuses a users store that cannot keep the proof of a phone', () => {
		const store = createMemoryStores();
		const { phoneProof: _, ...users } = store.users;
		expect(() =>
			janus({
				user: schema,
				phone: 'phone',
				store: { ...store, users },
			}),
		).toThrow('store.users.phoneProof is not true');
	});

	it('refuses a user whose phone is not in international form', async () => {
		const auth = janus({
			user: schema,
			phone: 'phone',
			store: createMemoryStores(),
		});
		expect(await rejection(auth.create({ phone: '0612345678' }))).toMatchObject(
			{
				code: 'USER_INVALID',
				issues: [
					{
						path: ['phone'],
						message: 'is not a phone number in international form (E.164)',
					},
				],
			},
		);
	});

	it('refuses a schema that declares phoneVerified on a phone type only', async () => {
		const declared = z.object({
			phone: z.string(),
			phoneVerified: z.boolean().optional(),
		});
		const phoneAuth = janus({
			// @ts-expect-error — janus sets phoneVerified on a type with a phone
			user: declared,
			phone: 'phone',
			store: createMemoryStores(),
		});
		expect(
			await rejection(
				phoneAuth.create({ phone: '+33612345678', phoneVerified: true }),
			),
		).toMatchObject({ code: 'USER_INVALID' });

		const mailAuth = janus({
			user: z.object({ email: z.email(), phoneVerified: z.string() }),
			store: createMemoryStores(),
		});
		const kept = await mailAuth.create({
			email: 'ada@example.test',
			phoneVerified: 'theirs',
		});
		expect(kept.phoneVerified).toBe('theirs');
	});
});
