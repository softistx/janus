/** The `client_name` a consent screen shows: text, short, and free of control characters. */

const MAX_NAME = 100;

/** The cleaned name, or a problem when it is not usable text. `undefined` and `''` give no name. */
export function clientName(
	value: unknown,
): { readonly name: string | null } | { readonly problem: string } {
	if (value === undefined || value === '') return { name: null };
	if (typeof value !== 'string')
		return { problem: 'client_name must be a string' };
	const name = value.trim();
	// biome-ignore lint/suspicious/noControlCharactersInRegex: refusing them is the point
	if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(name))
		return { problem: 'client_name must not contain control characters' };
	// Bidirectional controls can make a consent screen read other than it is.
	if (/[\u202a-\u202e\u2066-\u2069]/.test(name))
		return { problem: 'client_name must not contain bidirectional controls' };
	if (name.length > MAX_NAME) {
		return { problem: `client_name is longer than ${MAX_NAME} characters` };
	}
	return { name: name === '' ? null : name };
}
