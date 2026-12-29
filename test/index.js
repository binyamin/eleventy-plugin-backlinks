import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import Eleventy from '@11ty/eleventy';

import mod from '../src/index.js';

const root = (...rest) =>
	path.join(path.relative('.', import.meta.dirname), ...rest);

const elev = new Eleventy(root('stubs'), root('out'), {
	quietMode: true,
	config(e) {
		e.addPlugin(mod);
		e.dataFilterSelectors.add('backlinks');
	},
});

const results = await elev.toJSON();
const expected = {
	a: [{ url: '/notes/b/', title: undefined }],
	b: [
		{
			url: '/notes/a/',
			title: 'Note A',
		},
	],
	c: [],
};

assert.equal(results.length, 3);

for (const page of results) {
	const key = path.basename(page.url);
	assert.deepEqual(page.data.backlinks, expected[key]);
}

// Exercise nested links using a real Eleventy collection.
const nestedRoot = await mkdtemp(root('nested-'));
try {
	const files = {
		'notes/index.md': '[[inside]] [[shared]] [[root]] [[missing]]',
		'notes/alias.md': '[[ INSIDE.MD | alias]]',
		'notes/explicit.md': '[[nested/shared]] [[nested/root]]',
		'notes/nested/inside.md': 'Inside',
		'notes/nested/shared.md': 'Shared',
		'notes/other/shared.md': 'Other shared',
		'notes/root.md': 'Root',
		'notes/nested/root.md': 'Nested root',
	};
	for (const [name, content] of Object.entries(files)) {
		const filename = path.join(nestedRoot, name);
		await mkdir(path.dirname(filename), { recursive: true });
		await writeFile(filename, content);
	}

	const nestedElev = new Eleventy(nestedRoot, root('out'), {
		quietMode: true,
		config(e) {
			e.addPlugin(mod);
			e.dataFilterSelectors.add('backlinks');
		},
	});
	const expectedNested = {
		'/notes/': [],
		'/notes/explicit/': [],
		'/notes/alias/': [],
		'/notes/nested/inside/': ['/notes/', '/notes/alias/'],
		'/notes/nested/shared/': ['/notes/explicit/'],
		'/notes/other/shared/': [],
		'/notes/root/': ['/notes/'],
		'/notes/nested/root/': ['/notes/explicit/'],
	};
	const nestedResults = await nestedElev.toJSON();
	assert.equal(nestedResults.length, Object.keys(expectedNested).length);
	for (const page of nestedResults) {
		assert.deepEqual(
			page.data.backlinks.map((link) => link.url).sort(),
			expectedNested[page.url],
			page.url,
		);
	}
} finally {
	await rm(nestedRoot, { recursive: true, force: true });
}

console.log('Tests passed!');
