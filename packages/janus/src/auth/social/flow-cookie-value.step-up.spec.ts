import { describe, expect, it } from 'bun:test';
import { packFlow, unpackFlow } from './flow-cookie-value';
import { bindingOf, type FlowMeta } from './flow-secret';

const secret = 'A'.repeat(43);
const plain: FlowMeta = {
	type: 'user',
	provider: 'google',
	link: false,
	returnTo: '/home',
	stepUp: null,
};
const withStepUp = (stepUp: FlowMeta['stepUp']): FlowMeta => ({
	...plain,
	stepUp,
});
const body = (parts: string[]) =>
	`${secret}.${Buffer.from(parts.join('\u0000')).toString('base64url')}`;

describe('the flow cookie without a step-up: golden values', () => {
	// Computed with the code that predates stepUp. A change here is a change of
	// the cookie format or the binding for every flow in flight at a deploy.
	it("keeps today's four-part cookie", () => {
		expect(packFlow(secret, plain)).toBe(
			'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.dXNlcgBnb29nbGUAMAAvaG9tZQ',
		);
	});

	it("keeps today's binding, sign-in and link", () => {
		expect(bindingOf(secret, plain, 'user-1')).toBe(
			'071ddd38f5075faf1af4f133639b8f966b72ee97a1f9113f961d586f76c76da9',
		);
		expect(
			bindingOf(secret, { ...plain, link: true, returnTo: null }, 'user-2'),
		).toBe('50d48e6af78984acb17d6f2eb609e81b6beb990bedc9eae1fe501abf70a6ec32');
	});
});

describe('the flow cookie with a step-up', () => {
	it('round-trips each combination through six parts', () => {
		for (const stepUp of [
			{ acrValues: ['mfa', 'phr'], maxAge: 300 },
			{ acrValues: ['mfa'], maxAge: null },
			{ acrValues: null, maxAge: 0 },
		]) {
			const packed = packFlow(secret, withStepUp(stepUp));
			expect(unpackFlow(packed)).toEqual({
				secret,
				meta: withStepUp(stepUp),
			});
		}
	});

	it('binds the step-up: any change moves the binding', () => {
		const base = bindingOf(
			secret,
			withStepUp({ acrValues: ['mfa'], maxAge: 300 }),
			'u',
		);
		expect(bindingOf(secret, plain, 'u')).not.toBe(base);
		expect(
			bindingOf(secret, withStepUp({ acrValues: ['mfa'], maxAge: 301 }), 'u'),
		).not.toBe(base);
		expect(
			bindingOf(secret, withStepUp({ acrValues: ['phr'], maxAge: 300 }), 'u'),
		).not.toBe(base);
		expect(
			bindingOf(secret, withStepUp({ acrValues: ['mfa'], maxAge: null }), 'u'),
		).not.toBe(base);
	});

	it('refuses a six-part cookie with no step-up in it, and a malformed one', () => {
		const head = ['user', 'google', '0', ''];
		for (const tail of [
			['', ''],
			['mfa phr', 'abc'],
			['mfa', '05'],
			['mfa', '2592001'],
			['has\ttab', ''],
			[`${'x'.repeat(129)}`, ''],
			['a b c d e f g h i j k', ''],
		]) {
			expect(unpackFlow(body([...head, ...tail]))).toBeNull();
		}
	});

	it('refuses five or seven parts', () => {
		expect(unpackFlow(body(['user', 'google', '0', '', 'mfa']))).toBeNull();
		expect(
			unpackFlow(body(['user', 'google', '0', '', 'mfa', '5', 'x'])),
		).toBeNull();
	});
});
