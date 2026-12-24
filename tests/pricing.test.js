const test = require('node:test');
const assert = require('node:assert/strict');
const { DMAT_PRICE_RUPEES, getPriceRupeesForItem } = require('../api/_pricing');

test('dMAT server pricing matches exact tier schedule', () => {
  for (const mod of ['figures', 'math', 'latin']) {
    assert.equal(getPriceRupeesForItem(`${mod}:easy`), 29);
    assert.equal(getPriceRupeesForItem(`${mod}:medium`), 49);
    assert.equal(getPriceRupeesForItem(`${mod}:hard`), 69);
    assert.equal(getPriceRupeesForItem(`${mod}:simulation`), 99);
  }
  assert.equal(getPriceRupeesForItem('official:exam'), 149);
  assert.equal(Object.keys(DMAT_PRICE_RUPEES).length, 13);
});

test('getPriceRupeesForItem normalizes case and returns null for unknown items', () => {
  assert.equal(getPriceRupeesForItem('FIGURES:EASY'), 29);
  assert.equal(getPriceRupeesForItem('  official:exam '), 149);
  assert.equal(getPriceRupeesForItem('unknown:tier'), null);
  assert.equal(getPriceRupeesForItem(''), null);
});
