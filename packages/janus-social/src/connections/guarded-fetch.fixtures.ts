import { expect } from 'bun:test';
import { GuardError } from './guard-error';

export const URL_OK = 'https://idp.acme.test/token?code=SECRET-CODE';
export const publicDns = async () => ['8.8.8.8'];
export const json = 'application/json; charset=utf-8';

export interface Seen {
	calls: Array<{ input: unknown; init: RequestInit | undefined }>;
}

export function fake(make: () => Response): {
	fetch: typeof fetch;
	seen: Seen;
} {
	const seen: Seen = { calls: [] };
	const fetchFake = (async (input: unknown, init?: RequestInit) => {
		seen.calls.push({ input, init });
		return make();
	}) as unknown as typeof fetch;
	return { fetch: fetchFake, seen };
}

export const ok =
	(body = '{"a":1}', type = json) =>
	() =>
		new Response(body, { headers: { 'content-type': type } });

export async function refusal(promise: Promise<unknown>): Promise<GuardError> {
	const failure = await promise.then(
		() => undefined,
		(error: unknown) => error,
	);
	expect(failure).toBeInstanceOf(GuardError);
	return failure as GuardError;
}
