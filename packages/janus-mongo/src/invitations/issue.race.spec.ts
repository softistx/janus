import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { janus, scryptHasher } from '@softistx/janus';
import { z } from 'zod';
import { startMongo, type TestServer } from '../../test/server';
import { createMongoStores, syncMongoStores } from '../stores';
import { createMongoInvitations, syncMongoInvitations } from './index';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 120_000);

describe('invitations.issue on the Mongo store', () => {
	it('leaves exactly one pending invitation after concurrent issues for one address', async () => {
		const db = server.client.db('janusInvitationsIssueRace');
		await syncMongoStores(db);
		await syncMongoInvitations(db);
		const store = createMongoInvitations(db);
		const auth = janus({
			user: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
			hasher: scryptHasher({ cost: 10 }),
			store: createMongoStores(db),
			invitations: {
				store,
				create: (invitation) => ({ email: invitation.email }),
				onAccepted: async () => {},
			},
		});
		const issue = (email: string) =>
			auth.invitations.issue({
				email,
				name: 'Race',
				scope: 'org-1',
				role: 'member',
				invitedBy: null,
			});

		for (let round = 0; round < 10; round += 1) {
			const email = `race${round}@example.com`;
			await issue(email);
			const settled = await Promise.allSettled([
				issue(email),
				issue(email),
				issue(email),
			]);

			const pending = await auth.invitations.list('org-1', {
				status: 'pending',
			});
			expect(pending.items.filter((item) => item.email === email)).toHaveLength(
				1,
			);
			for (const result of settled) {
				if (result.status === 'rejected') {
					expect((result.reason as { code?: string }).code).toBe(
						'INVITATION_PENDING',
					);
				}
			}
		}
		await db.dropDatabase();
	});
});
