/**
 * Redeeming a flow at its callback: the cookie read, the `state` checked
 * before anything is spent, the token spent once, and the cookie's contents
 * checked against the binding the store holds. The provider is looked up last
 * (`find-provider.ts`), so a connection removed since `start` is
 * `SOCIAL_PROVIDER_UNKNOWN`, the flow spent.
 */

import { SocialError } from '../../errors/janus-error';
import type { ResolvedType, SocialProvider } from '../config';
import type { Context } from '../context';
import { hashSecret } from '../secrets';
import { unknownProvider } from './begin';
import { findProvider } from './find-provider';
import { unpackFlow } from './flow-cookie-value';
import {
	bindingOf,
	deriveFlow,
	type FlowMeta,
	type FlowValues,
	sameText,
} from './flow-secret';
import { callResolver } from './provider-call';

/** A flow redeemed: whose it is, what it asked for, and what the provider is given. */
export interface Redeemed {
	readonly type: ResolvedType;
	readonly meta: FlowMeta;
	/** The provider the flow names, looked up once here. */
	readonly provider: SocialProvider;
	readonly values: FlowValues;
	/** For a link flow, the user it belongs to; `null` for a sign-in. */
	readonly userId: string | null;
	/** When the flow was started: its token's `createdAt`. */
	readonly startedAt: Date;
}

/** `spent`: whether the flow was spent when this was refused. */
const mismatch = (where: string, why: string, spent: boolean) =>
	new SocialError('FLOW_MISMATCH', `${where}: ${why}`, { flowSpent: spent });

/**
 * Parses the cookie and checks the callback's `state` — both before the token
 * is spent, so a stranger's callback cannot burn the visitor's flow — then
 * spends the token.
 *
 * - no cookie, a malformed one, or a `state` that is not this flow's:
 *   `FLOW_MISMATCH`;
 * - an unknown, spent or lapsed token: `FLOW_EXPIRED`, a lapsed one spent
 *   all the same;
 * - contents that do not match the binding, or a link flow completed by
 *   somebody other than its user: `FLOW_MISMATCH`, the token spent;
 * - a flow of the other kind than the `purpose` expected:
 *   `FLOW_PURPOSE_MISMATCH`, the token spent.
 */
export async function redeemFlow(
	context: Context,
	input: {
		readonly callback: URLSearchParams;
		readonly flow: unknown;
		readonly purpose?: 'signIn' | 'link' | undefined;
		readonly current: { readonly user: { readonly id: string } } | null;
	},
	where: string,
): Promise<Redeemed> {
	const parsed = unpackFlow(input.flow);
	if (parsed === null) {
		throw mismatch(where, 'the flow cookie is missing or malformed', false);
	}
	const { secret, meta } = parsed;
	const values = deriveFlow(secret);
	const state = input.callback.get('state');
	if (state === null || !sameText(state, values.state)) {
		throw mismatch(where, "the callback's state is not this flow's", false);
	}

	const now = context.clock.now();
	const token = await context.store.tokens.consumeToken(
		hashSecret(secret),
		'socialFlow',
		now,
	);
	if (
		token === null ||
		token.spentAt !== null ||
		token.expiresAt.getTime() <= now.getTime()
	) {
		throw new SocialError(
			'FLOW_EXPIRED',
			`${where}: the flow is unknown, used or lapsed — start it again`,
			{ flowSpent: true },
		);
	}
	if (
		token.codeHash === null ||
		!sameText(token.codeHash, bindingOf(secret, meta, token.userId))
	) {
		throw mismatch(where, "the flow cookie's contents were changed", true);
	}
	if (input.purpose !== undefined && (input.purpose === 'link') !== meta.link) {
		throw new SocialError(
			'FLOW_PURPOSE_MISMATCH',
			`${where}: this is ${meta.link ? 'a link' : 'a sign-in'} flow, and ${input.purpose === 'link' ? 'a link' : 'a sign-in'} flow was expected`,
			{ flowSpent: true },
		);
	}
	if (meta.link && input.current?.user.id !== token.userId) {
		throw mismatch(where, 'this link was started by another user', true);
	}

	const type = context.config.types.get(meta.type);
	const provider =
		type === undefined
			? null
			: await callResolver(
					() =>
						findProvider(
							type.social,
							meta.provider,
							context.config.staticProviderNames,
						),
					meta.provider,
					{ returnTo: meta.returnTo },
				);
	if (type === undefined || provider === null) {
		throw unknownProvider(meta.provider, where, {
			returnTo: meta.returnTo,
			flowSpent: true,
		});
	}
	return {
		type,
		meta,
		provider,
		values,
		userId: meta.link ? token.userId : null,
		startedAt: token.createdAt,
	};
}
