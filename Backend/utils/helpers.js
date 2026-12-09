const mongoose = require("mongoose");

const escapeRegex = (value = "") => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === String(id);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (email) => (typeof email === "string" ? email.trim().toLowerCase() : "");

// Pricing rules shared by checkout and order creation. Keep in sync with the storefront copy.
const FREE_SHIPPING_THRESHOLD = 999;
const FLAT_SHIPPING = 99;
const GST_RATE = 0.18;

// Promo codes: code -> fraction off the items subtotal.
const PROMO_CODES = { SPHERE10: 0.1 };

const normalizePromo = (code) => {
    const c = typeof code === "string" ? code.trim().toUpperCase() : "";
    return PROMO_CODES[c] ? c : null;
};

// Shipping is decided on the full subtotal; GST applies after any discount.
const computeTotals = (itemsPrice, promoCode = null) => {
    const code = normalizePromo(promoCode);
    const discountPrice = code ? Math.round(itemsPrice * PROMO_CODES[code]) : 0;
    const taxable = Math.max(0, itemsPrice - discountPrice);
    const shippingPrice = itemsPrice >= FREE_SHIPPING_THRESHOLD || itemsPrice === 0 ? 0 : FLAT_SHIPPING;
    const taxPrice = Math.round(taxable * GST_RATE * 100) / 100;
    const totalAmount = Math.round((taxable + shippingPrice + taxPrice) * 100) / 100;
    return { itemsPrice, discountPrice, promoCode: code, shippingPrice, taxPrice, totalAmount };
};

module.exports = { PROMO_CODES, normalizePromo, escapeRegex, isValidId, EMAIL_RE, normalizeEmail, computeTotals, FREE_SHIPPING_THRESHOLD, FLAT_SHIPPING, GST_RATE };
