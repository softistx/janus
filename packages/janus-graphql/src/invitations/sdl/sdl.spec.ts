import { describe, expect, it } from 'bun:test';
import { janusInvitationTypeDefs } from './index';

describe('janusInvitationTypeDefs', () => {
	it('is graphql/janus-invitations.graphqls, byte for byte', async () => {
		const shipped = await Bun.file(
			new URL('../../../graphql/janus-invitations.graphqls', import.meta.url),
		).text();
		expect(janusInvitationTypeDefs).toBe(shipped);
	});
});
