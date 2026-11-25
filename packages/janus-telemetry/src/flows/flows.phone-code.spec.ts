import { describe, expect, it } from 'bun:test';
import { createMemoryStores, janus } from '@softistx/janus';
import { z } from 'zod';
import { collect } from '../../test/collect';
import { instrumentJanus } from './index';

const phone = '+237600000001';

function phoneSetup() {
	return instrumentJanus(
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
}

describe('instrumentJanus(), a code sent to a phone', () => {
	it('writes janus.phoneCode.sent and the sign-in — never the number, the code or the challenge', async () => {
		const auth = phoneSetup();
		const secrets: string[] = [];
		const { spans, logs } = await collect(async () => {
			const issued = await auth.member.phoneCode.request(phone);
			if (issued === null) throw new Error('expected a code');
			secrets.push(issued.code, issued.challenge);
			await auth.member.phoneCode.confirm(issued.challenge, issued.code);
		});

		expect(spans.map((span) => span.name)).toContain(
			'janus.member.phoneCode.confirm',
		);
		const sent = logs.find((log) => log.name === 'janus.phoneCode.sent');
		expect(sent?.attributes['janus.user.type']).toBe('member');
		const signedIn = logs.find((log) => log.name === 'janus.signIn');
		expect(signedIn?.attributes['janus.signIn.phoneCode']).toBe(true);
		const written = JSON.stringify({ spans, logs });
		for (const secret of secrets) expect(written).not.toContain(secret);
		expect(written).not.toContain(phone);
		expect(written).not.toContain('600000001');
	});

	it('warns janus.mail.throttled past the limit for a number', async () => {
		const auth = phoneSetup();
		const { logs } = await collect(async () => {
			for (let i = 0; i < 6; i++) {
				await auth.member.phoneCode.request(phone).then(
					() => undefined,
					() => undefined,
				);
			}
		});
		const throttled = logs.find((log) => log.name === 'janus.mail.throttled');
		expect(throttled?.attributes['janus.mail.flow']).toBe('phoneCode.request');
	});
});
