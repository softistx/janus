import { describe, expect, it } from 'bun:test';
import { setup } from '../../test/flow';
import {
	MCP_CLIENT_REDIRECT_URIS,
	MCP_METADATA_DOCUMENT_HOSTS,
	mcpClientDefaults,
} from './defaults';

describe('mcpClientDefaults', () => {
	it('lists the hosted Claude callbacks and the loopback callbacks', () => {
		expect(MCP_CLIENT_REDIRECT_URIS).toContain(
			'https://claude.ai/api/mcp/auth_callback',
		);
		expect(MCP_CLIENT_REDIRECT_URIS).toContain(
			'https://claude.com/api/mcp/auth_callback',
		);
		for (const host of ['localhost', '127.0.0.1', '[::1]']) {
			expect(MCP_CLIENT_REDIRECT_URIS).toContain(`http://${host}/callback`);
			expect(MCP_CLIENT_REDIRECT_URIS).toContain(
				`http://${host}/oauth/callback`,
			);
		}
		expect(MCP_METADATA_DOCUMENT_HOSTS).toEqual(['claude.ai', 'claude.com']);
	});

	it('is frozen', () => {
		expect(Object.isFrozen(mcpClientDefaults)).toBe(true);
		expect(Object.isFrozen(MCP_CLIENT_REDIRECT_URIS)).toBe(true);
		expect(Object.isFrozen(mcpClientDefaults.registration.dynamic)).toBe(true);
	});

	it('spreads into createOAuthServer: dynamic registration takes a loopback callback on any port, and refuses another URI', async () => {
		const { oauth } = setup(mcpClientDefaults);
		const uri = 'http://127.0.0.1:53682/callback';
		const wire = (redirectUris: string[]) => ({
			// biome-ignore lint/style/useNamingConvention: an OAuth wire key
			redirect_uris: redirectUris,
		});
		await expect(oauth.registerClient(wire([uri]))).resolves.toMatchObject(
			wire([uri]),
		);
		await expect(
			oauth.registerClient(wire(['https://elsewhere.example/callback'])),
		).rejects.toThrow();
	});
});
