// ==========================================================================
// Centralized API client for ShopSphere.
// Every call goes through request(): it attaches the JWT, parses JSON safely,
// surfaces the server's error message, and signs the user out on a 401.
// No call fakes success when the server fails.
// ==========================================================================

const rawUrl = (import.meta.env.VITE_API_URL || "/api").trim().replace(/\/+$/, "")
export const API_BASE_URL = rawUrl === "/api" ? "/api" : (rawUrl.endsWith("/api") ? rawUrl : `${rawUrl}/api`)

export const AUTH_EXPIRED_EVENT = "shopsphere:auth-expired"

const getToken = () => localStorage.getItem("shopsphere_token")

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.data = data
  }
}

const request = async (path, { method = "GET", body, auth = false, fallbackError = "Something went wrong" } = {}) => {
  const headers = {}
  if (body !== undefined) headers["Content-Type"] = "application/json"
  const token = getToken()
  if (auth && token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    })
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0)
  }

  let data = null
  const text = await res.text()
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { message: text }
    }
  }

  if (!res.ok) {
    if (res.status === 401 && auth && token) {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
    }
    throw new ApiError(data?.message || fallbackError, res.status, data)
  }
  return data
}

// ==================== AUTH ====================

export const authAPI = {
  register: (userData) => request("/auth/register", { method: "POST", body: userData, fallbackError: "Registration failed" }),
  verifyEmail: ({ email, otp }) => request("/auth/verify-email", { method: "POST", body: { email, otp }, fallbackError: "Verification failed" }),
  resendOTP: (email) => request("/auth/resend-otp", { method: "POST", body: { email }, fallbackError: "Couldn't send a new code" }),
  login: (credentials) => request("/auth/login", { method: "POST", body: credentials, fallbackError: "Login failed" }),
  logout: async () => {
    try {
      await request("/auth/logout", { method: "POST", auth: true })
    } catch {
      // Logging out is local; the server call is best effort.
    }
  },
  getUsers: () => request("/auth/users", { auth: true, fallbackError: "Couldn't load customers" })
}

// ==================== PRODUCTS ====================

export const productAPI = {
  getAll: async (params = {}) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""))
    const query = new URLSearchParams(clean).toString()
    const data = await request(`/product${query ? `?${query}` : ""}`, { auth: true, fallbackError: "Couldn't load products" })
    return Array.isArray(data) ? data : data?.products || []
  },
  getById: (id) => request(`/product/${encodeURIComponent(id)}`, { fallbackError: "Product not found" }),
  create: (productData) => request("/product", { method: "POST", body: productData, auth: true, fallbackError: "Failed to create product" }),
  update: (id, productData) => request(`/product/${encodeURIComponent(id)}`, { method: "PUT", body: productData, auth: true, fallbackError: "Failed to update product" }),
  delete: (id) => request(`/product/${encodeURIComponent(id)}`, { method: "DELETE", auth: true, fallbackError: "Failed to delete product" }),
  addReview: (productId, reviewData) => request(`/product/${encodeURIComponent(productId)}/review`, { method: "POST", body: reviewData, auth: true, fallbackError: "Failed to add review" })
}

// ==================== PAYMENTS (RAZORPAY) ====================

export const paymentAPI = {
  // The amount is taken from the saved order on the server.
  createOrder: ({ orderId }) => request("/payment/order", { method: "POST", body: { orderId }, auth: true, fallbackError: "Couldn't start the payment" }),
  verifyPayment: (paymentData) => request("/payment/verify", { method: "POST", body: paymentData, auth: true, fallbackError: "Payment verification failed" })
}

// ==================== ORDERS ====================

export const orderAPI = {
  create: async (orderData) => {
    const data = await request("/orders", { method: "POST", body: orderData, auth: true, fallbackError: "Couldn't place the order" })
    return data?.order || data
  },
  getAll: () => request("/orders", { auth: true, fallbackError: "Couldn't load orders" }),
  updateStatus: (orderId, status, paymentStatus) =>
    request(`/orders/${orderId}/status`, { method: "PUT", body: { status, ...(paymentStatus ? { paymentStatus } : {}) }, auth: true, fallbackError: "Failed to update order" }),
  getMyOrders: () => request("/orders/myorders", { auth: true, fallbackError: "Couldn't load your orders" }),
  getById: (id) => request(`/orders/${id}`, { auth: true, fallbackError: "Order not found" }),
  cancelOrder: (id) => request(`/orders/${id}/cancel`, { method: "PUT", auth: true, fallbackError: "Failed to cancel order" })
}

// ==================== USER ====================

export const userAPI = {
  getProfile: () => request("/users/profile", { auth: true, fallbackError: "Failed to fetch profile" }),
  updateProfile: (profileData) => request("/users/profile", { method: "PUT", body: profileData, auth: true, fallbackError: "Failed to update profile" }),
  changePassword: (passwords) => request("/users/change-password", { method: "PUT", body: passwords, auth: true, fallbackError: "Failed to change password" }),
  getAddresses: () => request("/users/addresses", { auth: true, fallbackError: "Failed to fetch addresses" }),
  addAddress: (addressData) => request("/users/addresses", { method: "POST", body: addressData, auth: true, fallbackError: "Failed to add address" }),
  updateAddress: (id, addressData) => request(`/users/addresses/${id}`, { method: "PUT", body: addressData, auth: true, fallbackError: "Failed to update address" }),
  deleteAddress: (id) => request(`/users/addresses/${id}`, { method: "DELETE", auth: true, fallbackError: "Failed to delete address" }),
  setDefaultAddress: (id) => request(`/users/addresses/${id}/default`, { method: "PUT", auth: true, fallbackError: "Failed to set default address" }),
  getPaymentPreferences: () => request("/users/payment-preferences", { auth: true, fallbackError: "Failed to fetch payment preferences" }),
  updatePaymentPreferences: (prefs) => request("/users/payment-preferences", { method: "PUT", body: prefs, auth: true, fallbackError: "Failed to update payment preferences" })
}

// ==================== CONTACT ====================

export const contactAPI = {
  sendMessage: (contactData) => request("/contact", { method: "POST", body: contactData, fallbackError: "Failed to send message" })
}

// ==================== AI CONCIERGE ====================

export const aiAPI = {
  chat: (messages) => request("/ai/chat", { method: "POST", body: { messages }, auth: true, fallbackError: "The concierge didn't respond" })
}

// ==================== ANALYTICS (ADMIN) ====================

export const analyticsAPI = {
  getDashboardStats: () => request("/analytics/admin/dashboard", { auth: true, fallbackError: "Couldn't load dashboard stats" })
}
