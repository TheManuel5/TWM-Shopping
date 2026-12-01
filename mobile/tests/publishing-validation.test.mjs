import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isNonNegativeIntegerText,
  normalizePositiveIntegerText,
  validateVariants,
} from '../src/features/publishing/validation.ts';

test('solo admite enteros no negativos, incluyendo cero', () => {
  assert.equal(isNonNegativeIntegerText(''), true);
  assert.equal(isNonNegativeIntegerText('0'), true);
  assert.equal(isNonNegativeIntegerText('12000'), true);
  assert.equal(isNonNegativeIntegerText('-1'), false);
  assert.equal(isNonNegativeIntegerText('1.5'), false);
  assert.equal(isNonNegativeIntegerText('abc'), false);
});

test('el precio oficial elimina ceros iniciales y rechaza cero como valor', () => {
  assert.equal(normalizePositiveIntegerText(''), '');
  assert.equal(normalizePositiveIntegerText('0'), '');
  assert.equal(normalizePositiveIntegerText('0000'), '');
  assert.equal(normalizePositiveIntegerText('00120'), '120');
  assert.equal(normalizePositiveIntegerText('1000'), '1000');
  assert.equal(normalizePositiveIntegerText('-1'), null);
});

test('permite precio cero en una variante y rechaza precios negativos', () => {
  const variant = { sku: 'SKU-1', size: 'Única', color: 'Negro', price: 0, stock: 0 };
  assert.equal(validateVariants([variant]), '');
  assert.match(validateVariants([{ ...variant, price: -1 }]), /mayor o igual que cero/);
});
