// Mirrors Backend/utils/helpers.js computeTotals(). The server's numbers are authoritative;
// these are for showing the shopper the same total before the order is saved.
export const FREE_SHIPPING_THRESHOLD = 999
export const FLAT_SHIPPING = 99
export const GST_RATE = 0.18
export const PROMO_CODES = { SPHERE10: 0.1 }

const PROMO_KEY = "shopsphere_promo"

export const normalizePromo = (code) => {
  const c = typeof code === "string" ? code.trim().toUpperCase() : ""
  return PROMO_CODES[c] ? c : null
}

export const computeTotals = (itemsPrice, promoCode = null) => {
  const code = normalizePromo(promoCode)
  const discountPrice = code ? Math.round(itemsPrice * PROMO_CODES[code]) : 0
  const taxable = Math.max(0, itemsPrice - discountPrice)
  const shippingPrice = itemsPrice >= FREE_SHIPPING_THRESHOLD || itemsPrice === 0 ? 0 : FLAT_SHIPPING
  const taxPrice = Math.round(taxable * GST_RATE * 100) / 100
  const totalAmount = Math.round((taxable + shippingPrice + taxPrice) * 100) / 100
  return { itemsPrice, discountPrice, promoCode: code, shippingPrice, taxPrice, totalAmount }
}

export const getSavedPromo = () => {
  try {
    return normalizePromo(localStorage.getItem(PROMO_KEY))
  } catch {
    return null
  }
}

export const savePromo = (code) => {
  try {
    if (code) localStorage.setItem(PROMO_KEY, code)
    else localStorage.removeItem(PROMO_KEY)
  } catch {
    // Storage may be unavailable (private mode); the promo just won't persist.
  }
}

export const formatINR = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
