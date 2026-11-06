import { ada, codeOf, query, setup } from '../../test/flow';

export async function approved(scope?: string) {
	const env = setup();
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(
		query(scope === undefined ? {} : { scope }),
	);
	const { redirectTo, grantId } = await env.oauth.approve(user, requestId);
	return { ...env, user, grantId, code: codeOf(redirectTo) };
}
