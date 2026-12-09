const Razorpay = require("razorpay");
const crypto = require("crypto");
const Order = require("../model/order");
const { isValidId } = require("../utils/helpers");
const { sendOrderConfirmation } = require("./orderController");

// Lazy initializer so the server still boots when Razorpay keys are missing.
const getRazorpayInstance = () => {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) return null;
    return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

const safeEqualHex = (a, b) => {
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
    return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
};

// @route POST /api/payment/order
// Body: { orderId } — the ShopSphere order to pay for. The amount always comes from that order.
const createOrder = async (req, res) => {
    try {
        const razorpayInstance = getRazorpayInstance();
        if (!razorpayInstance) {
            return res.status(503).json({ message: "Online payments are not configured. Please choose Cash on Delivery." });
        }

        const { orderId } = req.body || {};
        if (!isValidId(orderId)) {
            return res.status(400).json({ message: "A valid order id is required" });
        }

        const order = await Order.findOne({ _id: orderId, user: req.user._id });
        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }
        if (order.paymentStatus === "paid") {
            return res.status(400).json({ message: "This order is already paid" });
        }
        if (order.status === "cancelled") {
            return res.status(400).json({ message: "This order was cancelled" });
        }

        const razorpayOrder = await razorpayInstance.orders.create({
            amount: Math.round(order.totalAmount * 100), // paise
            currency: "INR",
            receipt: order._id.toString(),
            notes: { shopsphereOrderId: order._id.toString() }
        });

        order.razorpayOrderId = razorpayOrder.id;
        await order.save();

        res.status(200).json({
            id: razorpayOrder.id,
            amount: razorpayOrder.amount,
            currency: razorpayOrder.currency,
            keyId: process.env.RAZORPAY_KEY_ID.trim()
        });
    } catch (error) {
        console.error("Error creating Razorpay order:", error);
        res.status(502).json({ message: "Could not start the payment. Please try again." });
    }
};

// @route POST /api/payment/verify
const verifyPayment = async (req, res) => {
    try {
        const body = req.body || {};
        const razorpayOrderId = body.razorpay_order_id || body.razorpayOrderId;
        const paymentId = body.razorpay_payment_id || body.razorpayPaymentId;
        const signature = body.razorpay_signature || body.razorpaySignature;
        const { orderId } = body;

        if (!razorpayOrderId || !paymentId || !signature || !isValidId(orderId)) {
            return res.status(400).json({ success: false, message: "Missing payment verification parameters" });
        }

        const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
        if (!secret) {
            return res.status(503).json({ success: false, message: "Online payments are not configured" });
        }

        const order = await Order.findOne({ _id: orderId, user: req.user._id });
        if (!order || order.razorpayOrderId !== razorpayOrderId) {
            return res.status(400).json({ success: false, message: "Payment does not match this order" });
        }

        const expected = crypto.createHmac("sha256", secret).update(`${razorpayOrderId}|${paymentId}`).digest("hex");
        if (!safeEqualHex(expected, signature)) {
            order.paymentStatus = "failed";
            await order.save();
            return res.status(400).json({ success: false, message: "Payment signature is invalid" });
        }

        if (order.paymentStatus !== "paid") {
            order.paymentStatus = "paid";
            order.paymentId = paymentId;
            order.paidAt = new Date();
            if (order.status === "pending") order.status = "processing";
            await order.save();
            sendOrderConfirmation(order, req.user).catch(() => {});
        }

        return res.status(200).json({ success: true, message: "Payment verified", order });
    } catch (error) {
        console.error("Error verifying payment:", error);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// @route POST /api/payment/webhook (Razorpay servers)
// Mounted with express.raw() in index.js so the HMAC is computed over the exact bytes Razorpay sent.
const verifyWebhook = async (req, res) => {
    try {
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
        if (!webhookSecret) {
            return res.status(503).json({ message: "Webhook secret is not configured" });
        }

        const signature = req.headers["x-razorpay-signature"];
        const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
        const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
        if (!safeEqualHex(expected, signature)) {
            return res.status(400).json({ message: "Invalid webhook signature" });
        }

        const event = JSON.parse(rawBody.toString("utf8"));
        if (event.event === "payment.captured" || event.event === "order.paid") {
            const payment = event.payload?.payment?.entity;
            if (payment?.order_id) {
                const order = await Order.findOne({ razorpayOrderId: payment.order_id });
                if (order && order.paymentStatus !== "paid") {
                    order.paymentStatus = "paid";
                    order.paymentId = payment.id;
                    order.paidAt = new Date();
                    if (order.status === "pending") order.status = "processing";
                    await order.save();
                }
            }
        }
        return res.status(200).json({ status: "ok" });
    } catch (error) {
        console.error("Error handling webhook:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// @route GET /api/payment/:paymentId (admin)
const getPaymentDetails = async (req, res) => {
    try {
        const razorpayInstance = getRazorpayInstance();
        if (!razorpayInstance) {
            return res.status(503).json({ message: "Razorpay keys not configured" });
        }
        const payment = await razorpayInstance.payments.fetch(req.params.paymentId);
        res.status(200).json(payment);
    } catch (error) {
        console.error("Error fetching payment details:", error);
        res.status(404).json({ message: "Payment not found" });
    }
};

module.exports = {
    createOrder,
    verifyPayment,
    verifyWebhook,
    getPaymentDetails
};
