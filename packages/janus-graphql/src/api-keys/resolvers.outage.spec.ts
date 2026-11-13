import { describe, expect, it } from 'bun:test';
import {
	BOUND,
	CREATE,
	codeOf,
	created,
	MINE,
	REVOKE,
	setup,
	signedUp,
	WORKSPACE,
} from './resolvers.fixtures';

async function down() {
	const h = setup();
	const ada = await signedUp(h, 'ada@example.test');
	const key = await created(h, ada.as);
	h.outage.keys = true;
	return { h, ada, key };
}

describe('the API key fields over a key store that throws StoreFailure', () => {
	const fields = [
		['apiKeys', MINE, { b: WORKSPACE }],
		['boundApiKeys', BOUND, { b: WORKSPACE }],
		['createApiKey', CREATE, { n: 'CLI', b: WORKSPACE }],
		['revokeApiKey', REVOKE, { b: WORKSPACE }],
	] as const;
	for (const [field, query, variables] of fields) {
		it(`answers ${field} SERVICE_UNAVAILABLE, 503 — never NOT_FOUND`, async () => {
			const { h, ada, key } = await down();
			const done = await h.ask(query, { i: key.id, ...variables }, ada.as);
			expect(done.status).toBe(503);
			expect(codeOf(done.body)).toBe('SERVICE_UNAVAILABLE');
		});
	}
});
