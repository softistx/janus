import type { Context } from '../context';
import { spendOneTime } from '../one-time';

/** Spends a step-up's challenge, refusing it when this call did not. */
export const spendStepUp = (context: Context, secret: string, where: string) =>
	spendOneTime(context, secret, 'stepUp', where, 'challenge');
