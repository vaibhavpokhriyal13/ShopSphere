const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const { blockDemo } = require("../utils/demo");

const demoReadOnly = blockDemo("The demo account can't change account details. Create a free account to save your own.");
const {
    getUserProfile,
    updateUserProfile,
    changePassword,
    getAddresses,
    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    getPaymentPreferences,
    updatePaymentPreferences,
    getWishlist,
    toggleWishlist,
    getRecentlyViewed,
    addRecentlyViewed,
    clearRecentlyViewed
} = require("../controllers/userController");

// Profile & Password
router.route("/profile")
    .get(protect, getUserProfile)
    .put(protect, demoReadOnly, updateUserProfile);

router.route("/change-password")
    .put(protect, demoReadOnly, changePassword);

// Addresses
router.route("/addresses")
    .get(protect, getAddresses)
    .post(protect, demoReadOnly, addAddress);

router.route("/addresses/:id")
    .put(protect, demoReadOnly, updateAddress)
    .delete(protect, demoReadOnly, deleteAddress);

router.route("/addresses/:id/default")
    .put(protect, demoReadOnly, setDefaultAddress);

// Payment Preferences
router.route("/payment-preferences")
    .get(protect, getPaymentPreferences)
    .put(protect, demoReadOnly, updatePaymentPreferences);

// Wishlist
router.route("/wishlist")
    .get(protect, getWishlist);

router.route("/wishlist/toggle")
    .post(protect, toggleWishlist);

// Recently Viewed
router.route("/recently-viewed")
    .get(protect, getRecentlyViewed)
    .post(protect, addRecentlyViewed)
    .delete(protect, clearRecentlyViewed);

module.exports = router;
