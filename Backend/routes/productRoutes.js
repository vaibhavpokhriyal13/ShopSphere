const express = require("express");
const router = express.Router();
const multer = require("multer");

const upload = multer({
    dest: "uploads/",
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif|avif)$/.test(file.mimetype))
});

const { protect, optionalAuth } = require("../middleware/authMiddleware");
const { blockDemo } = require("../utils/demo");
const { admin } = require("../middleware/adminMiddleware");

const {
    getProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct,
    reviewProduct
} = require("../controllers/productController");

router.route("/")
    .get(optionalAuth, getProducts)
    .post(protect, admin, upload.single("image"), createProduct);

router.route("/:id")
    .get(getProductById)
    .put(protect, admin, upload.single("image"), updateProduct)
    .delete(protect, admin, deleteProduct);

router.route("/:id/review").post(protect, blockDemo("Reviews can't be posted from the demo account. Create a free account to leave one."), reviewProduct);

module.exports = router;
