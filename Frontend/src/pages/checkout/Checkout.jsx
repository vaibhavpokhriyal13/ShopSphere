import React, { useState, useEffect } from "react"
import { Link } from "react-router-dom"
import { useCart } from "../../context/CartContext"
import { useAuth } from "../../context/AuthContext"
import { orderAPI, paymentAPI, userAPI } from "../../services/api"
import { computeTotals, getSavedPromo, savePromo, formatINR } from "../../utils/pricing"
import "../../styles/checkout.css"

const indianStates = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh",
  "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
  "West Bengal"
]


const loadRazorpay = () =>
  new Promise((resolve) => {
    if (window.Razorpay) return resolve(true)
    const script = document.createElement("script")
    script.src = "https://checkout.razorpay.com/v1/checkout.js"
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })

const Checkout = () => {
  const { cart, cartTotal, clearCart } = useCart()
  const { user } = useAuth()

  const [formData, setFormData] = useState({
    firstName: user?.name ? user.name.split(" ")[0] : "",
    lastName: user?.name ? user.name.split(" ").slice(1).join(" ") : "",
    phone: user?.phone || "",
    address: "",
    city: "",
    state: "Karnataka",
    zip: "",
    country: "India",
    paymentMethod: "UPI" // "UPI" | "CARD" | "COD"
  })

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isPaymentFailed, setIsPaymentFailed] = useState(false)
  const [failedReason, setFailedReason] = useState("")
  const [orderResult, setOrderResult] = useState(null)
  // An order saved on the server but not yet paid. Retrying payment reuses it instead of creating duplicates.
  const [pendingOrder, setPendingOrder] = useState(null)
  const [errorMsg, setErrorMsg] = useState("")

  // Prefill from the default saved address, if there is one.
  useEffect(() => {
    let cancelled = false
    userAPI.getAddresses()
      .then((list) => {
        if (cancelled || !Array.isArray(list) || list.length === 0) return
        const addr = list.find((a) => a.isDefault) || list[0]
        const [first, ...rest] = (addr.fullName || "").split(" ")
        setFormData((prev) => ({
          ...prev,
          firstName: first || prev.firstName,
          lastName: rest.join(" ") || prev.lastName,
          phone: addr.phone || prev.phone,
          address: [addr.street, addr.apartment].filter(Boolean).join(", "),
          city: addr.city || prev.city,
          state: addr.state || prev.state,
          zip: addr.pinCode || prev.zip
        }))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const handleChange = (e) => {
    const key = e.target.id || e.target.name
    let value = e.target.value
    if (key === "phone") value = value.replace(/\D/g, "").slice(0, 10)
    if (key === "zip") value = value.replace(/\D/g, "").slice(0, 6)
    if (key === "paymentMethod" && pendingOrder && value === "COD") {
      // Switching an unpaid online order to COD: release it so stock isn't held twice.
      orderAPI.cancelOrder(pendingOrder._id).catch(() => {})
      setPendingOrder(null)
    }
    setFormData({ ...formData, [key]: value })
  }

  const [promoCode] = useState(getSavedPromo)
  const totals = pendingOrder
    ? { itemsPrice: pendingOrder.itemsPrice, discountPrice: pendingOrder.discountPrice || 0, promoCode: pendingOrder.promoCode, shippingPrice: pendingOrder.shippingPrice, taxPrice: pendingOrder.taxPrice, totalAmount: pendingOrder.totalAmount }
    : computeTotals(cartTotal, promoCode)
  const subtotal = totals.itemsPrice
  const shippingCost = totals.shippingPrice
  const gstTaxes = totals.taxPrice
  const grandTotal = totals.totalAmount

  const validate = () => {
    if (!formData.firstName.trim()) return "Please enter your name."
    if (!/^\d{10}$/.test(formData.phone)) return "Enter a valid 10-digit mobile number."
    if (!formData.address.trim() || !formData.city.trim() || !formData.state) return "Please complete the shipping address."
    if (!/^\d{6}$/.test(formData.zip)) return "PIN code must be 6 digits."
    return ""
  }

  const finishSuccess = (order) => {
    setOrderResult(order)
    setPendingOrder(null)
    setIsSubmitted(true)
    setIsPaymentFailed(false)
    clearCart()
    savePromo(null)
    setIsSubmitting(false)
  }

  const failPayment = (reason) => {
    setFailedReason(reason)
    setIsPaymentFailed(true)
    setIsSubmitting(false)
  }

  const handleSubmit = async (e) => {
    if (e && typeof e.preventDefault === "function") e.preventDefault()
    const problem = validate()
    if (problem) {
      setErrorMsg(problem)
      return
    }
    if (cart.length === 0 && !pendingOrder) {
      setErrorMsg("Your bag is empty.")
      return
    }

    setIsSubmitting(true)
    setErrorMsg("")
    setIsPaymentFailed(false)

    const isOnlinePayment = formData.paymentMethod === "UPI" || formData.paymentMethod === "CARD"
    const customerName = `${formData.firstName} ${formData.lastName}`.trim()

    try {
      // 1. Save the order (or reuse the unpaid one from a previous attempt).
      let dbOrder = pendingOrder
      if (!dbOrder) {
        dbOrder = await orderAPI.create({
          items: cart.map((item) => ({ product: item._id || item.id, quantity: item.quantity })),
          address: formData.address,
          city: formData.city,
          state: formData.state,
          pin: formData.zip,
          phone: formData.phone,
          paymentMethod: formData.paymentMethod,
          promoCode: promoCode || undefined,
          shippingDetails: { name: customerName }
        })
      }

      // 2. Cash on Delivery is confirmed immediately.
      if (!isOnlinePayment) {
        finishSuccess(dbOrder)
        return
      }

      setPendingOrder(dbOrder)

      // 3. Online payment through Razorpay. The amount comes from the saved order on the server.
      const sdkReady = await loadRazorpay()
      if (!sdkReady) {
        failPayment("The payment window couldn't load. Check your connection, or switch to Cash on Delivery.")
        return
      }
      const rzpOrder = await paymentAPI.createOrder({ orderId: dbOrder._id })

      const rzp = new window.Razorpay({
        key: rzpOrder.keyId,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        name: "ShopSphere",
        description: `Order #${dbOrder._id.toString().slice(-8).toUpperCase()}`,
        order_id: rzpOrder.id,
        handler: async (response) => {
          try {
            const verified = await paymentAPI.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              orderId: dbOrder._id
            })
            finishSuccess(verified.order || { ...dbOrder, paymentId: response.razorpay_payment_id, paymentStatus: "paid" })
          } catch (verifyErr) {
            failPayment(
              `We couldn't confirm this payment (${verifyErr.message}). If money left your account, it will be matched to order #${dbOrder._id.toString().slice(-8).toUpperCase()} or refunded. Contact support with payment ID ${response.razorpay_payment_id}.`
            )
          }
        },
        prefill: {
          name: customerName || user?.name || "",
          email: user?.email || "",
          contact: formData.phone
        },
        theme: { color: "#1f1d1a" },
        modal: {
          ondismiss: () => failPayment("You closed the payment window before finishing. Nothing was charged.")
        }
      })
      rzp.on("payment.failed", (failRes) => {
        failPayment(failRes.error?.description || "The payment was declined. Try again or use another method.")
      })
      rzp.open()
    } catch (err) {
      setErrorMsg(err.message || "Could not complete your order. Please try again.")
      setIsSubmitting(false)
    }
  }

  // ==================== PAYMENT FAILED / CANCELLED SCREEN ====================
  if (isPaymentFailed) {
    return (
      <main className="stitch-checkout-container stitch-page-enter">
        <div className="stitch-success-card" style={{ borderTop: "4px solid var(--danger)" }}>
          <div
            style={{
              width: "72px",
              height: "72px",
              borderRadius: "50%",
              background: "var(--danger-soft)",
              color: "var(--danger)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1.5rem"
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: "40px" }}>
              cancel
            </span>
          </div>

          <h2 style={{ fontSize: "32px", fontWeight: 700, marginBottom: "0.75rem", letterSpacing: "-0.03em", color: "var(--ink)" }}>
            Payment Incomplete or Cancelled
          </h2>

          <p style={{ fontSize: "15px", color: "var(--muted)", marginBottom: "1.75rem", lineHeight: 1.6, maxWidth: "520px", marginLeft: "auto", marginRight: "auto" }}>
            {failedReason || "Your payment process was interrupted or cancelled. Don't worry, your bag items are safely preserved and no funds were deducted."}
          </p>

          {/* Transaction Summary Box */}
          <div
            style={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: "0.75rem",
              padding: "1.25rem 1.5rem",
              marginBottom: "2rem",
              textAlign: "left",
              maxWidth: "440px",
              marginLeft: "auto",
              marginRight: "auto"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.5rem", fontSize: "14px", color: "var(--muted)" }}>
              <span>Total Payable Amount:</span>
              <strong style={{ fontSize: "15px" }}>{formatINR(grandTotal)}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "14px", color: "var(--muted)" }}>
              <span>Selected Method:</span>
              <span style={{ fontWeight: 600, color: "var(--ink)" }}>
                {formData.paymentMethod === "UPI" ? "UPI (GPay / PhonePe / Paytm)" : formData.paymentMethod === "CARD" ? "Card / Net Banking" : "Online payment"}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: "flex", justifyContent: "center", gap: "1rem", flexWrap: "wrap" }}>
            <button
              onClick={() => {
                setIsPaymentFailed(false)
                setErrorMsg("")
                handleSubmit()
              }}
              className="stitch-complete-btn"
              style={{
                maxWidth: "220px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                cursor: "pointer",
                background: "var(--ink)",
                color: "#ffffff"
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>refresh</span>
              <span>Retry payment</span>
            </button>

            <Link
              to="/shop"
              className="stitch-filter-pill"
              style={{
                textDecoration: "none",
                padding: "0.85rem 1.5rem",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                background: "#ffffff",
                border: "1px solid rgba(0,0,0,0.15)",
                boxShadow: "0 2px 6px rgba(0,0,0,0.05)"
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>storefront</span>
              <span>Continue shopping</span>
            </Link>
          </div>

          <div style={{ marginTop: "1.5rem" }}>
            <button
              onClick={() => {
                if (pendingOrder) {
                  orderAPI.cancelOrder(pendingOrder._id).catch(() => {})
                  setPendingOrder(null)
                }
                setIsPaymentFailed(false)
                setFormData((prev) => ({ ...prev, paymentMethod: "COD" }))
                setErrorMsg("")
              }}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--muted)",
                fontSize: "13px",
                fontWeight: 600,
                textDecoration: "underline",
                cursor: "pointer"
              }}
            >
              Or switch to Cash on Delivery (COD) →
            </button>
          </div>
        </div>
      </main>
    )
  }

  // ==================== ORDER SUCCESS SCREEN ====================
  if (isSubmitted) {
    return (
      <main className="stitch-checkout-container stitch-page-enter">
        <div className="stitch-success-card">
          <span className="material-symbols-outlined stitch-success-icon">
            check_circle
          </span>
          <h2 style={{ fontSize: "36px", fontWeight: 700, marginBottom: "0.75rem", letterSpacing: "-0.03em" }}>
            Order placed
          </h2>
          <p style={{ fontSize: "16px", color: "var(--muted)", marginBottom: "1.5rem" }}>
            Thank you, <strong>{formData.firstName || user?.name || "Customer"}</strong>. Your order <strong>#{orderResult?._id ? orderResult._id.toString().slice(-8).toUpperCase() : ""}</strong> has been confirmed.
            <span style={{ display: "block", marginTop: "8px", fontSize: "14px", color: "var(--ink)", fontWeight: 600 }}>
              Payment Method: {formData.paymentMethod === "UPI" ? "UPI (Google Pay / PhonePe / Paytm)" : formData.paymentMethod === "CARD" ? "Card / Net Banking" : "Cash on Delivery"} • {orderResult?.paymentStatus === "paid" ? "Paid" : "Pay on delivery"} • Total {formatINR(orderResult?.totalAmount)}
            </span>
            {orderResult?.paymentId && (
              <span style={{ display: "block", marginTop: "4px", fontSize: "13px", color: "var(--success)" }}>
                Payment Ref ID: {orderResult.paymentId}
              </span>
            )}
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: "1rem", flexWrap: "wrap" }}>
            <Link to="/orders" className="stitch-complete-btn" style={{ maxWidth: "240px", display: "inline-block", textAlign: "center", textDecoration: "none" }}>
              View my orders
            </Link>
            <Link to="/shop" className="stitch-filter-pill" style={{ textDecoration: "none", padding: "0.9rem 1.5rem" }}>
              Continue shopping
            </Link>
          </div>
        </div>
      </main>
    )
  }

  if (cart.length === 0 && !pendingOrder) {
    return (
      <main className="stitch-checkout-container stitch-page-enter">
        <div className="stitch-empty-cart">
          <span className="material-symbols-outlined stitch-empty-icon">shopping_bag</span>
          <h2 className="stitch-empty-title">Your bag is empty</h2>
          <p className="stitch-empty-desc">Add something to your bag before checking out.</p>
          <Link to="/shop" className="stitch-complete-btn" style={{ maxWidth: "240px", display: "inline-block", textAlign: "center", textDecoration: "none" }}>
            Browse the shop
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="stitch-checkout-container stitch-page-enter">
      <div className="stitch-checkout-grid">
        {/* Left Column: Shipping & Payment */}
        <div>
          {errorMsg && (
            <div style={{ background: "var(--danger-soft)", color: "var(--danger)", padding: "1rem", borderRadius: "8px", marginBottom: "2rem" }}>
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {/* Shipping Address Section */}
            <section className="stitch-checkout-section">
              <h2 className="stitch-checkout-section-title">Delivery Address (India)</h2>
              <div className="stitch-input-grid">
                {/* First Name */}
                <div className="stitch-floating-input">
                  <input
                    id="firstName"
                    type="text"
                    required
                    placeholder=" "
                    value={formData.firstName}
                    onChange={handleChange}
                  />
                  <label htmlFor="firstName">First name</label>
                </div>

                {/* Last Name */}
                <div className="stitch-floating-input">
                  <input
                    id="lastName"
                    type="text"
                    required
                    placeholder=" "
                    value={formData.lastName}
                    onChange={handleChange}
                  />
                  <label htmlFor="lastName">Last name</label>
                </div>

                {/* 10-Digit Mobile Number */}
                <div className="stitch-floating-input stitch-input-full">
                  <input
                    id="phone"
                    type="tel"
                    maxLength="10"
                    required
                    placeholder=" "
                    value={formData.phone}
                    onChange={handleChange}
                  />
                  <label htmlFor="phone">10-Digit Mobile Number (e.g. 9876543210)</label>
                </div>

                {/* Street Address */}
                <div className="stitch-floating-input stitch-input-full">
                  <input
                    id="address"
                    type="text"
                    required
                    placeholder=" "
                    value={formData.address}
                    onChange={handleChange}
                  />
                  <label htmlFor="address">Flat / House No., Building, Street Name</label>
                </div>

                {/* City */}
                <div className="stitch-floating-input">
                  <input
                    id="city"
                    type="text"
                    required
                    placeholder=" "
                    value={formData.city}
                    onChange={handleChange}
                  />
                  <label htmlFor="city">City / District</label>
                </div>

                {/* State Dropdown */}
                <div className="stitch-floating-input">
                  <select
                    id="state"
                    name="state"
                    value={formData.state}
                    onChange={handleChange}
                    style={{
                      width: "100%",
                      background: "transparent",
                      borderRadius: "9999px",
                      padding: "24px 24px 8px 24px",
                      border: "1px solid transparent",
                      fontSize: "15px",
                      color: "var(--ink)",
                      outline: "none"
                    }}
                  >
                    {indianStates.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="state" style={{ top: "10px", fontSize: "10px", fontWeight: 700 }}>
                    State
                  </label>
                </div>

                {/* PIN Code */}
                <div className="stitch-floating-input">
                  <input
                    id="zip"
                    type="text"
                    maxLength="6"
                    required
                    placeholder=" "
                    value={formData.zip}
                    onChange={handleChange}
                  />
                  <label htmlFor="zip">6-Digit PIN Code (e.g. 560038)</label>
                </div>

                {/* Country */}
                <div className="stitch-floating-input">
                  <input
                    id="country"
                    type="text"
                    disabled
                    value="India"
                    style={{ opacity: 0.7 }}
                  />
                  <label htmlFor="country" style={{ top: "10px", fontSize: "10px", fontWeight: 700 }}>
                    Country
                  </label>
                </div>
              </div>
            </section>

            {/* Payment Method Section */}
            <section className="stitch-checkout-section">
              <h2 className="stitch-checkout-section-title">Payment method</h2>
              <div className="stitch-payment-options">
                {/* 1. UPI / GPAY OPTION */}
                <label className={`stitch-payment-option ${formData.paymentMethod === "UPI" ? "selected" : ""}`}>
                  <div className="stitch-payment-option-left">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="UPI"
                      checked={formData.paymentMethod === "UPI"}
                      onChange={handleChange}
                      className="stitch-payment-radio"
                    />
                    <div>
                      <span className="stitch-payment-name">UPI / QR (Google Pay, PhonePe, Paytm, BHIM)</span>
                      <div style={{ fontSize: "13px", color: "var(--success)", marginTop: "2px", fontWeight: 600 }}>
                        ⚡ Instant UPI payment via Razorpay secure gateway
                      </div>
                    </div>
                  </div>
                  <span className="material-symbols-outlined" style={{ fontSize: "24px", color: "var(--ink)" }}>
                    qr_code_2
                  </span>
                </label>

                {/* 2. CARDS / NET BANKING */}
                <label className={`stitch-payment-option ${formData.paymentMethod === "CARD" ? "selected" : ""}`}>
                  <div className="stitch-payment-option-left">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="CARD"
                      checked={formData.paymentMethod === "CARD"}
                      onChange={handleChange}
                      className="stitch-payment-radio"
                    />
                    <div>
                      <span className="stitch-payment-name">Debit / Credit Cards &amp; Net Banking</span>
                      <div style={{ fontSize: "13px", color: "var(--muted)", marginTop: "2px" }}>
                        Visa, MasterCard, RuPay &amp; 50+ Indian banks via Razorpay
                      </div>
                    </div>
                  </div>
                  <span className="material-symbols-outlined" style={{ fontSize: "24px", color: "var(--ink)" }}>
                    credit_card
                  </span>
                </label>

                {/* 3. CASH ON DELIVERY OPTION */}
                <label className={`stitch-payment-option ${formData.paymentMethod === "COD" ? "selected" : ""}`}>
                  <div className="stitch-payment-option-left">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="COD"
                      checked={formData.paymentMethod === "COD"}
                      onChange={handleChange}
                      className="stitch-payment-radio"
                    />
                    <div>
                      <span className="stitch-payment-name">Cash / QR on Delivery (COD)</span>
                      <div style={{ fontSize: "13px", color: "var(--muted)", marginTop: "2px" }}>
                        Pay via cash or UPI QR at your doorstep upon delivery
                      </div>
                    </div>
                  </div>
                  <span className="material-symbols-outlined" style={{ fontSize: "24px" }}>
                    payments
                  </span>
                </label>
              </div>
            </section>
          </form>
        </div>

        {/* Right Column: Order Summary */}
        <div>
          <div className="stitch-checkout-summary-box">
            <h3 className="stitch-summary-heading">Order summary</h3>

            {/* Mini Cart Items */}
            <div className="stitch-mini-cart-list">
              {cart.length > 0 ? (
                cart.map((item) => (
                  <div key={item.id || item._id} className="stitch-mini-cart-item">
                    <div className="stitch-mini-cart-thumb">
                      <img src={item.imageURL || item.image} alt={item.name} />
                    </div>
                    <div className="stitch-mini-cart-info">
                      <div className="stitch-mini-cart-name">{item.name}</div>
                      <div className="stitch-mini-cart-qty">Qty: {item.quantity}</div>
                    </div>
                    <div className="stitch-mini-cart-price">
                      ₹{(Number(item.price) * item.quantity).toLocaleString("en-IN")}
                    </div>
                  </div>
                ))
              ) : null}
            </div>

            {/* Totals */}
            <div className="stitch-checkout-totals">
              <div className="stitch-checkout-total-row">
                <span>Items subtotal</span>
                <span style={{ fontWeight: 600 }}>{formatINR(subtotal)}</span>
              </div>
              {totals.discountPrice > 0 && (
                <div className="stitch-checkout-total-row">
                  <span>Promo {totals.promoCode}</span>
                  <span>-{formatINR(totals.discountPrice)}</span>
                </div>
              )}
              <div className="stitch-checkout-total-row">
                <span>Delivery</span>
                <span style={{ color: shippingCost === 0 ? "var(--success)" : "var(--ink)", fontWeight: 600 }}>
                  {shippingCost === 0 ? "Free" : formatINR(shippingCost)}
                </span>
              </div>
              <div className="stitch-checkout-total-row">
                <span>GST (18%)</span>
                <span>{formatINR(gstTaxes)}</span>
              </div>
            </div>

            {/* Grand Total */}
            <div className="stitch-checkout-grand-total">
              <span>Total payable</span>
              <span>{formatINR(grandTotal)}</span>
            </div>

            {/* Complete Purchase Button */}
            {user?.isDemo && (
              <p role="note" style={{ fontSize: "14px", color: "var(--muted)", background: "var(--line)", padding: "0.75rem 1rem", borderRadius: "var(--radius-sm)", margin: "0 0 0.75rem" }}>
                You're using the demo account, so orders can't be placed.{" "}
                <Link to="/register" style={{ color: "var(--ink)", fontWeight: 600 }}>Create a free account</Link> to check out.
              </p>
            )}
            <button
              type="button"
              disabled={isSubmitting || user?.isDemo}
              onClick={handleSubmit}
              className="stitch-complete-btn"
            >
              {isSubmitting ? "Processing…" : formData.paymentMethod === "COD" ? `Place order · ${formatINR(grandTotal)}` : `Pay ${formatINR(grandTotal)}`}
            </button>

            <div style={{ textAlign: "center", fontSize: "11px", color: "var(--muted)", marginTop: "0.75rem" }}>
              Payments are processed by Razorpay. 7-day returns on unused items.
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}

export default Checkout
