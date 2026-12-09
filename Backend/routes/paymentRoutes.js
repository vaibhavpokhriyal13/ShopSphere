const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { admin } = require("../middleware/adminMiddleware");
const {
    createOrder,
    verifyPayment,
    getPaymentDetails
} = require("../controllers/paymentController");
const router = express.Router();

// The webhook is mounted separately in index.js (it needs the raw request body).
router.post("/order", protect, createOrder);
router.post("/verify", protect, verifyPayment);
router.get("/:paymentId", protect, admin, getPaymentDetails);

module.exports = router;
