import { describe, expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { verifyStandardWebhook } from './standard';

// The test vector of the Standard Webhooks specification (standard-webhooks
// repository, README "Verifying signatures").
const specSecret = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
const specId = 'msg_p5jXN8AQM9LWM0D4loKWxJek';
const specTimestamp = '1614265330';
const specBody = '{"test": 2432232314}';
const specSignature = 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=';
const specNow = new Date(1614265330 * 1000);

const headers = (signature = specSignature, timestamp = specTimestamp) => ({
	'webhook-id': specId,
	'webhook-timestamp': timestamp,
	'webhook-signature': signature,
});

const other = `whsec_${Buffer.alloc(32, 7).toString('base64')}`;
function signWith(secret: string, id: string, ts: string, body: string) {
	const key = Buffer.from(secret.slice(6), 'base64');
	return `v1,${createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64')}`;
}

describe('verifyStandardWebhook', () => {
	test('accepts the specification vector', () => {
		const result = verifyStandardWebhook({
			secrets: [specSecret],
			headers: headers(),
			body: specBody,
			now: specNow,
		});
		expect(result).toEqual({
			id: specId,
			timestamp: new Date(1614265330 * 1000),
			payload: { test: 2432232314 },
		});
	});

	test('reads a fetch Headers and a Node record with any key case', () => {
		const fetchHeaders = new Headers(headers());
		expect(
			verifyStandardWebhook({
				secrets: [specSecret],
				headers: fetchHeaders,
				body: specBody,
				now: specNow,
			}),
		).not.toBeNull();
		const node = {
			'Webhook-Id': specId,
			'Webhook-Timestamp': specTimestamp,
			'Webhook-Signature': specSignature,
		};
		expect(
			verifyStandardWebhook({
				secrets: [specSecret],
				headers: node,
				body: specBody,
				now: specNow,
			}),
		).not.toBeNull();
	});

	test('accepts several signatures in the header, whichever matches', () => {
		const foreign = signWith(other, specId, specTimestamp, specBody);
		for (const signature of [
			`${foreign} ${specSignature}`,
			`${specSignature} ${foreign}`,
			`v2,AAAA ${specSignature}`,
		]) {
			expect(
				verifyStandardWebhook({
					secrets: [specSecret],
					headers: headers(signature),
					body: specBody,
					now: specNow,
				}),
			).not.toBeNull();
		}
	});

	test('rotation: any of the secrets may have signed', () => {
		const signed = signWith(other, specId, specTimestamp, specBody);
		const options = { headers: headers(signed), body: specBody, now: specNow };
		expect(
			verifyStandardWebhook({ ...options, secrets: [specSecret, other] }),
		).not.toBeNull();
		expect(
			verifyStandardWebhook({ ...options, secrets: [other, specSecret] }),
		).not.toBeNull();
		expect(
			verifyStandardWebhook({ ...options, secrets: [specSecret] }),
		).toBeNull();
	});

	test('refuses a tampered body, id, timestamp or signature', () => {
		const base = { secrets: [specSecret] as [string], now: specNow };
		expect(
			verifyStandardWebhook({
				...base,
				headers: headers(),
				body: '{"test": 2432232315}',
			}),
		).toBeNull();
		expect(
			verifyStandardWebhook({
				...base,
				headers: { ...headers(), 'webhook-id': 'msg_other' },
				body: specBody,
			}),
		).toBeNull();
		expect(
			verifyStandardWebhook({
				...base,
				headers: headers(specSignature, '1614265331'),
				body: specBody,
			}),
		).toBeNull();
		expect(
			verifyStandardWebhook({
				...base,
				headers: headers('v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OF='),
				body: specBody,
			}),
		).toBeNull();
		expect(
			verifyStandardWebhook({
				...base,
				headers: headers('g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE='),
				body: specBody,
			}),
		).toBeNull();
	});

	test('refuses missing or malformed headers', () => {
		const base = {
			secrets: [specSecret] as [string],
			body: specBody,
			now: specNow,
		};
		for (const name of [
			'webhook-id',
			'webhook-timestamp',
			'webhook-signature',
		]) {
			const partial: Record<string, string> = { ...headers() };
			delete partial[name];
			expect(verifyStandardWebhook({ ...base, headers: partial })).toBeNull();
		}
		expect(
			verifyStandardWebhook({
				...base,
				headers: headers(specSignature, 'abc'),
			}),
		).toBeNull();
	});

	test('replay window: 5 minutes by default, toleranceMs to change it', () => {
		const base = {
			secrets: [specSecret] as [string],
			headers: headers(),
			body: specBody,
		};
		const at = (ms: number) => new Date(1614265330 * 1000 + ms);
		expect(verifyStandardWebhook({ ...base, now: at(300_000) })).not.toBeNull();
		expect(verifyStandardWebhook({ ...base, now: at(300_001) })).toBeNull();
		expect(verifyStandardWebhook({ ...base, now: at(-300_001) })).toBeNull();
		expect(
			verifyStandardWebhook({ ...base, now: at(-300_000) }),
		).not.toBeNull();
		expect(
			verifyStandardWebhook({ ...base, now: at(60_001), toleranceMs: 60_000 }),
		).toBeNull();
		expect(
			verifyStandardWebhook({ ...base, now: at(60_000), toleranceMs: 60_000 }),
		).not.toBeNull();
	});

	test('answers null when the signed body is not JSON', () => {
		const body = 'not json';
		const signature = signWith(specSecret, specId, specTimestamp, body);
		expect(
			verifyStandardWebhook({
				secrets: [specSecret],
				headers: headers(signature),
				body,
				now: specNow,
			}),
		).toBeNull();
	});

	test('wiring mistakes are a TypeError', () => {
		const base = { headers: headers(), body: specBody, now: specNow };
		expect(() =>
			verifyStandardWebhook({ ...base, secrets: [] as never }),
		).toThrow(TypeError);
		expect(() => verifyStandardWebhook({ ...base, secrets: ['nope'] })).toThrow(
			/whsec_/,
		);
		expect(() =>
			verifyStandardWebhook({
				...base,
				secrets: [specSecret],
				toleranceMs: Number.NaN,
			}),
		).toThrow(TypeError);
		expect(() =>
			verifyStandardWebhook({
				...base,
				secrets: [specSecret],
				toleranceMs: -1,
			}),
		).toThrow(TypeError);
		expect(() =>
			verifyStandardWebhook({
				...base,
				secrets: [specSecret],
				now: new Date('x'),
			}),
		).toThrow(TypeError);
	});
});
