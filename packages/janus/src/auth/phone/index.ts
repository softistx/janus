/**
 * Signing in with a code sent to the user's phone — by SMS, or any channel
 * the application picks: `janus` issues and checks the code, the application
 * sends it. The e-mailed code's rules, on a number: six digits, five
 * attempts, ten minutes, one live code per user by default, counted per number.
 */

import type { At } from '../at';
import type { ResolvedType } from '../config';
import type { AnyUser, Context } from '../context';
import type { Finish } from '../email-sign-in';
import type { PhoneCodeApi, SignInResult } from '../types';
import { changePhoneFlows } from './change-phone';
import { confirmPhoneCode } from './confirm';
import { preparePhoneCode } from './request';

export { refusePhoneWithoutProof } from './wiring';
export { changePhoneFlows };

export function phoneCodeFlows(
	context: Context,
	type: ResolvedType,
	at: At,
	finish: Finish,
): PhoneCodeApi<AnyUser, SignInResult<AnyUser>, AnyUser | null>['phoneCode'] {
	return {
		async request(phone) {
			const where = at('phoneCode.request');
			return (
				await preparePhoneCode(context, type, String(phone), where)
			).send();
		},

		async prepare(phone) {
			return preparePhoneCode(
				context,
				type,
				String(phone),
				at('phoneCode.prepare'),
			);
		},

		async confirm(challenge, code, options) {
			return confirmPhoneCode(
				context,
				type,
				finish,
				{ challenge, code, options },
				at,
			);
		},
	};
}
