import { describe, expect, it } from 'bun:test';
import { buildSchema } from 'graphql';
import { janusTypeDefs } from '../sdl';
import { janusPasskeyTypeDefs } from './sdl';
import { janusPasskeySignInTypeDefs } from './sign-in.sdl';

describe('janusPasskeySignInTypeDefs', () => {
	it('is graphql/janus-passkey-sign-in.graphqls, byte for byte', async () => {
		const shipped = await Bun.file(
			new URL('../../graphql/janus-passkey-sign-in.graphqls', import.meta.url),
		).text();
		expect(janusPasskeySignInTypeDefs).toBe(shipped);
	});

	it('builds beside the passkey SDL, with an anonymous option query and sign-in mutation', () => {
		const schema = buildSchema(
			`${janusTypeDefs}${janusPasskeyTypeDefs}${janusPasskeySignInTypeDefs}type Query { ok: String } type Mutation { noop: Boolean }`,
		);
		expect(
			String(schema.getQueryType()?.getFields()['passkeySignInOptions']?.type),
		).toBe('JanusPasskeySignInChallenge!');
		const field = schema.getMutationType()?.getFields()['passkeySignIn'];
		expect(String(field?.type)).toBe('PasskeySignedIn!');
		expect(field?.astNode?.directives?.length ?? 0).toBe(0);
	});
});
