import Decimal from 'decimal.js'
import type { ProductStock } from './types'

export const defaultMarkup = '6'
const maxProductPrice = '9999999999999999.99'
const PricingDecimal = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP })
const percentageFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })

export function validMarkup(value: string) {
  return /^\d{1,15}(?:\.\d{1,2})?$/.test(value)
}

export function validProductPrice(value: string) {
  return /^\d+(?:\.\d{1,2})?$/.test(value) && new PricingDecimal(value).lte(maxProductPrice)
}

export function formatMarkup(value: string) {
  return `${percentageFormat.format(Number(value))}%`
}

export function purchaseCost(row?: ProductStock) {
  return row?.harga_beli_acuan ?? row?.harga_beli_terakhir ?? null
}

export function productPricing(cost: string | null, sale: string | null, target: string) {
  if (!cost || !validMarkup(target)) return { markup: null, recommendation: null, below: false }
  const buy = new PricingDecimal(cost)
  if (buy.lte(0)) return { markup: null, recommendation: null, below: false }

  const increase = new PricingDecimal(target)
  const difference = sale === null ? null : new PricingDecimal(sale).minus(buy).mul(100)
  const recommended = buy.mul(increase.plus(100)).div(10000).ceil().mul(100)
  return {
    markup: difference?.div(buy).toDecimalPlaces(2).toString() ?? null,
    recommendation: recommended.lte(maxProductPrice) ? recommended.toFixed(0) : null,
    below: difference?.lt(buy.mul(increase)) ?? false,
  }
}
