import { describe, expect, it } from 'bun:test';
import { createMemoryStores, janus } from '@softistx/janus';
import { z } from 'zod';
import { collect } from '../../test/collect';
import { instrumentJanus } from './index';

const phone = '+237600000001';

describe('instrumentJanus(), findByPhone', () => {
	it('traces it with the user it found, never the number', async () => {
		const auth = instrumentJanus(
			janus({
				users: {
					member: {
						schema: z.strictObject({ phone: z.string() }),
						phone: { field: 'phone', signUp: true },
					},
				},
				store: createMemoryStores(),
			}),
		);
		const user = await auth.member.create({ phone });

		const { spans, logs } = await collect(async () => {
			await auth.member.findByPhone('+237 600 000 001');
			await auth.member.findByPhone('+237600000002');
		});

		const traced = spans.filter(
			(span) => span.name === 'janus.member.findByPhone',
		);
		expect(traced).toHaveLength(2);
		expect(traced[0]?.attributes).toMatchObject({
			'janus.user.type': 'member',
			'user.id': user.id,
		});
		expect(traced[1]?.attributes['user.id']).toBeUndefined();
		const written = JSON.stringify({ spans, logs });
		expect(written).not.toContain('600000001');
		expect(written).not.toContain('600000002');
	});
});
