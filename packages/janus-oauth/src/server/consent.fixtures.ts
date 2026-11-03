/** The consent specs' user and session request. Specs only. */

export const ada = { email: 'ada@example.test', name: 'Ada Lovelace' };

export function bearer(token: string): Request {
	return new Request('https://id.example.test/consent', {
		headers: { authorization: `Bearer ${token}` },
	});
}
