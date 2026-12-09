const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema({
    product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product"
    },
    name: { type: String, default: "Product" },
    image: { type: String },
    price: { type: Number, default: 0, min: 0 },
    quantity: {
        type: Number,
        required: true,
        min: 1,
        default: 1
    }
});

const orderSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    items: {
        type: [orderItemSchema],
        validate: [(v) => Array.isArray(v) && v.length > 0, "An order needs at least one item"]
    },
    itemsPrice: { type: Number, default: 0 },
    discountPrice: { type: Number, default: 0 },
    promoCode: { type: String },
    shippingPrice: { type: Number, default: 0 },
    taxPrice: { type: Number, default: 0 },
    totalAmount: {
        type: Number,
        required: true,
        min: 0
    },
    status: {
        type: String,
        enum: ["pending", "processing", "shipped", "delivered", "cancelled"],
        default: "pending"
    },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pin: { type: String, required: true },
    country: { type: String, required: true, default: "India" },
    phone: { type: String, required: true },
    paymentMethod: {
        type: String,
        default: "RAZORPAY"
    },
    paidAt: { type: Date },
    deliveredAt: { type: Date },
    cancelledAt: { type: Date },
    shippingDetails: {
        name: { type: String },
        phone: { type: String },
        email: { type: String },
        address: { type: String },
        city: { type: String },
        state: { type: String },
        pin: { type: String },
        country: { type: String, default: "India" }
    },
    razorpayOrderId: { type: String, index: true },
    paymentId: { type: String },
    paymentStatus: {
        type: String,
        enum: ["pending", "paid", "failed", "refunded"],
        default: "pending"
    }
}, { timestamps: true });

module.exports = mongoose.model("Order", orderSchema);
