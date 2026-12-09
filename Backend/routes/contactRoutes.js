const express = require("express");
const router = express.Router();
const { rateLimit } = require("../middleware/rateLimit");
const { submitContactForm } = require("../controllers/contactController");

router.post("/", rateLimit({ windowMs: 60 * 60 * 1000, max: 5, message: "You've sent several messages already. Please try again later." }), submitContactForm);

module.exports = router;
