const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { admin } = require("../middleware/adminMiddleware");
const { blockDemo } = require("../utils/demo");
const demoNoOrders = blockDemo("Orders can't be placed from the demo account. Create a free account to check out.");
const {
    createOrder,
    verifyPayment,
    getPaymentDetails
} = require("../controllers/paymentController");
const router = express.Router();

// The webhook is mounted separately in index.js (it needs the raw request body).
router.post("/order", protect, demoNoOrders, createOrder);
router.post("/verify", protect, demoNoOrders, verifyPayment);
router.get("/:paymentId", protect, admin, getPaymentDetails);

module.exports = router;
