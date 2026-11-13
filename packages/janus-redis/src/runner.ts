import type { Call } from './replies';

/** Runs a script, and makes every rejection one the port allows. */
export type Evaluate = (
	call: Call,
	script: string,
	args: readonly string[],
) => Promise<unknown>;

/** What a slot's methods call: a script's reply, already decoded. */
export type Run = <T>(
	operation: string,
	script: string,
	args: readonly string[],
	decode: (reply: unknown, call: Call) => T,
) => Promise<T>;

export function runner(
	evaluate: Evaluate,
	slot: Call['slot'],
	prefix: string,
): Run {
	return async (operation, script, args, decode) => {
		const call = { slot, operation };
		return decode(await evaluate(call, script, [prefix, ...args]), call);
	};
}

export const ignore = () => undefined;
