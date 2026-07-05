const express = require("express");
const router = express.Router();

const { userLogin, userRegister, adminLogin, getMe } = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");

// User auth routes
router.post("/user/login", userLogin);
router.post("/user/register", userRegister);

// Admin auth route
router.post("/admin/login", adminLogin);

// Shared: get current logged-in user/admin (requires token)
router.get("/me", protect, getMe);

module.exports = router;
