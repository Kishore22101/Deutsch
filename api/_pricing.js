// api/_pricing.js – Single source of truth for dMAT server-side pricing (INR rupees).

const DMAT_PRICE_RUPEES = {
  'figures:easy': 29,
  'figures:medium': 49,
  'figures:hard': 69,
  'figures:simulation': 99,
  'math:easy': 29,
  'math:medium': 49,
  'math:hard': 69,
  'math:simulation': 99,
  'latin:easy': 29,
  'latin:medium': 49,
  'latin:hard': 69,
  'latin:simulation': 99,
  'official:exam': 149
};

function getPriceRupeesForItem(itemKey) {
  const key = String(itemKey || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(DMAT_PRICE_RUPEES, key)) {
    return DMAT_PRICE_RUPEES[key];
  }
  return null;
}

module.exports = {
  DMAT_PRICE_RUPEES,
  getPriceRupeesForItem
};
