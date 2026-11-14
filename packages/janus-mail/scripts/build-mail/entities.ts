const NAMED_ENTITIES: Readonly<Record<string, string>> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: '\u00a0',
	rsquo: '’',
	lsquo: '‘',
	rdquo: '”',
	ldquo: '“',
	laquo: '«',
	raquo: '»',
	hellip: '…',
	ndash: '–',
	mdash: '—',
	zwj: '\u200d',
};

/** Decodes the named (the common ones) and numeric (`&#233;`, `&#xe9;`) entities of an HTML text. */
export function decodeEntities(text: string): string {
	return text.replace(
		/&(?:#(\d+)|#[xX]([\da-fA-F]+)|([a-zA-Z][a-zA-Z\d]*));/g,
		(whole, dec?: string, hex?: string, name?: string) => {
			if (name !== undefined) return NAMED_ENTITIES[name] ?? whole;
			const code = Number.parseInt(
				(dec ?? hex) as string,
				dec === undefined ? 16 : 10,
			);
			return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
		},
	);
}
