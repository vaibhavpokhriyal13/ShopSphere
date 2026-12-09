const Order = require("../model/order");
const Product = require("../model/Product");
const sendEmail = require("../utils/sendEmail");
const { isValidId, computeTotals } = require("../utils/helpers");

const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"];
const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"];
const PAYMENT_METHODS = ["UPI", "CARD", "COD"];
const MAX_QTY_PER_ITEM = 10;

const shortId = (order) => order._id.toString().slice(-8).toUpperCase();

const restoreStock = async (order) => {
    for (const item of order.items || []) {
        if (item.product) {
            await Product.updateOne({ _id: item.product }, { $inc: { countInStock: item.quantity || 1 } });
        }
    }
};

// @route POST /api/orders
// Prices, totals and stock are resolved from the database. The client only says what and how many.
const createOrder = async (req, res) => {
    const { items, address, city, state, pin, phone, paymentMethod, shippingDetails, promoCode } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: "Your bag is empty" });
    }

    const method = PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : null;
    if (!method) {
        return res.status(400).json({ message: "Choose a payment method: UPI, CARD or COD" });
    }

    const orderAddress = String(address || shippingDetails?.address || "").trim();
    const orderCity = String(city || shippingDetails?.city || "").trim();
    const orderState = String(state || shippingDetails?.state || "").trim();
    const orderPin = String(pin || shippingDetails?.pin || "").trim();
    const orderPhone = String(phone || shippingDetails?.phone || "").replace(/\D/g, "");

    if (!orderAddress || !orderCity || !orderState) {
        return res.status(400).json({ message: "Please complete the shipping address" });
    }
    if (!/^\d{6}$/.test(orderPin)) {
        return res.status(400).json({ message: "PIN code must be 6 digits" });
    }
    if (!/^\d{10}$/.test(orderPhone.slice(-10)) || orderPhone.length < 10) {
        return res.status(400).json({ message: "Enter a valid 10-digit mobile number" });
    }

    // Merge duplicate lines and validate ids.
    const wanted = new Map();
    for (const it of items) {
        const rawId = String(it?.product?._id || it?.product || it?.id || it?._id || "");
        if (!isValidId(rawId)) {
            return res.status(400).json({ message: "One of the items in your bag is no longer available. Please remove it and try again." });
        }
        const qty = Math.floor(Number(it.quantity) || 1);
        if (qty < 1) {
            return res.status(400).json({ message: "Quantity must be at least 1" });
        }
        wanted.set(rawId, (wanted.get(rawId) || 0) + qty);
    }

    const products = await Product.find({ _id: { $in: [...wanted.keys()] } });
    const byId = new Map(products.map((p) => [p._id.toString(), p]));

    const orderItems = [];
    for (const [id, qty] of wanted) {
        const product = byId.get(id);
        if (!product || product.status === "archived" || product.status === "draft") {
            return res.status(400).json({ message: "One of the items in your bag is no longer available. Please remove it and try again." });
        }
        if (qty > MAX_QTY_PER_ITEM) {
            return res.status(400).json({ message: `You can order at most ${MAX_QTY_PER_ITEM} of "${product.name}"` });
        }
        if (product.countInStock < qty) {
            return res.status(400).json({
                message: product.countInStock > 0
                    ? `Only ${product.countInStock} left of "${product.name}"`
                    : `"${product.name}" is out of stock`
            });
        }
        orderItems.push({
            product: product._id,
            name: product.name,
            image: product.imageURL,
            price: product.price,
            quantity: qty
        });
    }

    // Reserve stock atomically; roll back what was taken if any line fails.
    const reserved = [];
    for (const item of orderItems) {
        const result = await Product.updateOne(
            { _id: item.product, countInStock: { $gte: item.quantity } },
            { $inc: { countInStock: -item.quantity } }
        );
        if (result.modifiedCount !== 1) {
            for (const r of reserved) {
                await Product.updateOne({ _id: r.product }, { $inc: { countInStock: r.quantity } });
            }
            return res.status(409).json({ message: `"${item.name}" just sold out. Please update your bag.` });
        }
        reserved.push(item);
    }

    try {
        const itemsPrice = orderItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
        const totals = computeTotals(itemsPrice, promoCode);
        const customerName = String(shippingDetails?.name || req.user.name || "Customer").trim();

        const newOrder = await Order.create({
            user: req.user._id,
            items: orderItems,
            ...totals,
            address: orderAddress,
            city: orderCity,
            state: orderState,
            pin: orderPin,
            country: "India",
            phone: orderPhone.slice(-10),
            paymentMethod: method,
            paymentStatus: "pending",
            shippingDetails: {
                name: customerName,
                phone: orderPhone.slice(-10),
                email: req.user.email,
                address: orderAddress,
                city: orderCity,
                state: orderState,
                pin: orderPin,
                country: "India"
            }
        });

        // COD orders are confirmed right away; online orders are confirmed once payment is verified.
        if (method === "COD") {
            sendOrderConfirmation(newOrder, req.user).catch(() => {});
        }

        res.status(201).json({ message: "Order created", order: newOrder });
    } catch (error) {
        for (const r of reserved) {
            await Product.updateOne({ _id: r.product }, { $inc: { countInStock: r.quantity } });
        }
        console.error("Error creating order:", error);
        res.status(500).json({ message: "Could not create your order. Please try again." });
    }
};

const sendOrderConfirmation = async (order, user) => {
    if (!user?.email) return;
    const lines = order.items
        .map((it) => `- ${it.name} x ${it.quantity}: Rs. ${(it.price * it.quantity).toLocaleString("en-IN")}`)
        .join("\n");
    const text = `Hello ${user.name || "there"},\n\nThank you for shopping with ShopSphere. Your order #${shortId(order)} is confirmed.\n\n${lines}\n\nItems: Rs. ${order.itemsPrice.toLocaleString("en-IN")}\n${order.discountPrice ? `Discount (${order.promoCode}): -Rs. ${order.discountPrice.toLocaleString("en-IN")}\n` : ""}Shipping: ${order.shippingPrice ? `Rs. ${order.shippingPrice}` : "Free"}\nGST (18%): Rs. ${order.taxPrice.toLocaleString("en-IN")}\nTotal: Rs. ${order.totalAmount.toLocaleString("en-IN")}\n\nPayment: ${order.paymentMethod} (${order.paymentStatus})\nShipping to: ${order.address}, ${order.city}, ${order.state} ${order.pin}\n\nYou can follow this order from the Orders page in your account.\n\nThe ShopSphere Team`;
    await sendEmail(user.email, `Order confirmed #${shortId(order)} - ShopSphere`, text);
};

// @route GET /api/orders/myorders
const myOrders = async (req, res) => {
    try {
        const orders = await Order.find({ user: req.user._id })
            .populate("items.product", "name price imageURL category")
            .sort({ createdAt: -1 });
        res.status(200).json(orders);
    } catch (error) {
        console.error("Error getting orders:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// @route GET /api/orders (admin)
const getOrders = async (req, res) => {
    try {
        const allOrders = await Order.find()
            .populate("user", "name email")
            .populate("items.product", "name price imageURL")
            .sort({ createdAt: -1 });
        res.status(200).json(allOrders);
    } catch (error) {
        console.error("Error getting orders:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// @route GET /api/orders/:id (owner or admin)
const getOrderById = async (req, res) => {
    if (!isValidId(req.params.id)) {
        return res.status(404).json({ message: "Order not found" });
    }
    try {
        const foundOrder = await Order.findById(req.params.id)
            .populate("user", "name email")
            .populate("items.product", "name price imageURL");
        const ownerId = foundOrder?.user?._id?.toString();
        if (!foundOrder || (ownerId !== req.user._id.toString() && req.user.role !== "admin")) {
            return res.status(404).json({ message: "Order not found" });
        }
        res.status(200).json(foundOrder);
    } catch (error) {
        console.error("Error getting order:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// @route PUT /api/orders/:id/status (admin)
const updateOrderStatus = async (req, res) => {
    const { status, paymentStatus } = req.body || {};
    if (status !== undefined && !ORDER_STATUSES.includes(status)) {
        return res.status(400).json({ message: "Invalid order status" });
    }
    if (paymentStatus !== undefined && paymentStatus !== null && !PAYMENT_STATUSES.includes(paymentStatus)) {
        return res.status(400).json({ message: "Invalid payment status" });
    }
    if (!isValidId(req.params.id)) {
        return res.status(404).json({ message: "Order not found" });
    }

    try {
        const foundOrder = await Order.findById(req.params.id);
        if (!foundOrder) {
            return res.status(404).json({ message: "Order not found" });
        }

        if (status && status !== foundOrder.status) {
            if (foundOrder.status === "cancelled") {
                return res.status(400).json({ message: "Cancelled orders cannot be reopened" });
            }
            if (status === "cancelled") {
                await restoreStock(foundOrder);
                foundOrder.cancelledAt = new Date();
                if (foundOrder.paymentStatus === "paid") foundOrder.paymentStatus = "refunded";
            }
            if (status === "delivered") {
                foundOrder.deliveredAt = new Date();
                if (foundOrder.paymentMethod === "COD" && foundOrder.paymentStatus === "pending") {
                    foundOrder.paymentStatus = "paid";
                    foundOrder.paidAt = new Date();
                }
            }
            foundOrder.status = status;
        }
        if (paymentStatus) {
            foundOrder.paymentStatus = paymentStatus;
            if (paymentStatus === "paid" && !foundOrder.paidAt) foundOrder.paidAt = new Date();
        }

        await foundOrder.save();
        res.status(200).json({ message: "Order updated", order: foundOrder });
    } catch (error) {
        console.error("Error updating order:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// @route PUT /api/orders/:id/cancel (owner or admin)
const cancelOrder = async (req, res) => {
    if (!isValidId(req.params.id)) {
        return res.status(404).json({ message: "Order not found" });
    }
    try {
        const foundOrder = await Order.findById(req.params.id);
        if (!foundOrder || (foundOrder.user.toString() !== req.user._id.toString() && req.user.role !== "admin")) {
            return res.status(404).json({ message: "Order not found" });
        }

        if (foundOrder.status === "cancelled") {
            return res.status(400).json({ message: "Order is already cancelled" });
        }
        if (foundOrder.status === "shipped" || foundOrder.status === "delivered") {
            return res.status(400).json({ message: "This order has already shipped and can no longer be cancelled. You can request a return once it arrives." });
        }

        foundOrder.status = "cancelled";
        foundOrder.cancelledAt = new Date();
        if (foundOrder.paymentStatus === "paid") foundOrder.paymentStatus = "refunded";
        await foundOrder.save();
        await restoreStock(foundOrder);

        res.status(200).json({ message: "Order cancelled", order: foundOrder });
    } catch (error) {
        console.error("Error cancelling order:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

module.exports = {
    createOrder,
    myOrders,
    getOrders,
    getOrderById,
    updateOrderStatus,
    cancelOrder,
    sendOrderConfirmation,
    restoreStock
};
