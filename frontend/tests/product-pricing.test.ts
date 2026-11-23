import assert from 'node:assert/strict'
import test from 'node:test'
import { productPricing, purchaseCost } from '../lib/product-pricing'

test('harga rekomendasi dibulatkan ke atas setiap Rp100', () => {
  assert.equal(productPricing('1001', null, '6').recommendation, '1100')
  assert.equal(productPricing('10000', null, '6').recommendation, '10600')
  assert.equal(productPricing('10000', null, '6.01').recommendation, '10700')
})

test('peringatan memakai markup asli sebelum pembulatan tampilan', () => {
  assert.deepEqual(productPricing('10000', '10599.99', '6'), {
    markup: '6',
    recommendation: '10600',
    below: true,
  })
  assert.equal(productPricing('10000', '10600', '6').below, false)
  assert.equal(productPricing('10000', '10601', '6').below, false)
  assert.equal(productPricing('10000', '9800', '6').markup, '-2')
})

test('harga beli manual nol tetap mengalahkan harga pembelian terakhir', () => {
  const stock = { id: 1, stok: '4', harga_beli_acuan: '0', harga_beli_terakhir: '8000' }
  assert.equal(purchaseCost(stock), '0')
  assert.equal(purchaseCost({ ...stock, harga_beli_acuan: null }), '8000')
  for (const cost of ['0', null]) {
    assert.deepEqual(productPricing(cost, '10000', '6'), {
      markup: null,
      recommendation: null,
      below: false,
    })
  }
})
