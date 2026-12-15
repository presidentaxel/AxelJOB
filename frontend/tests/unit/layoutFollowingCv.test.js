import assert from 'node:assert/strict';
import { test } from 'node:test';

import { layoutFollowingCv } from '../../src/lib/betaCanvasTemplate.js';

const layout = (block, extra) => ({ pages: [{ blocks: [block] }], ...extra });

test('tout est lu dans le CV : la mise en page suit', () => {
  const semantic = layout({ type: 'experiences' });
  assert.equal(layoutFollowingCv(semantic), semantic);
});

test('texte figé sans marque : écarté, avec marque : gardé', () => {
  const frozen = { type: 'text', content: 'Résumé du profil' };
  assert.equal(layoutFollowingCv(layout(frozen)), null);
  const marked = layout(frozen, { adapted: true });
  assert.equal(layoutFollowingCv(marked), marked);
});
