const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "visahub_secret_key_2024";

// Middleware to protect routes — verifies JWT token
const protect = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Unauthorized: No token provided." });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded; // { id, email, role }
        next();
    } catch (err) {
        return res.status(401).json({ message: "Unauthorized: Invalid or expired token." });
    }
};

// Middleware to restrict to admin role only
const adminOnly = (req, res, next) => {
    if (!req.user || (req.user.role !== "admin" && req.user.role !== "staff")) {
        return res.status(403).json({ message: "Forbidden: Admin access required." });
    }
    next();
};

module.exports = { protect, adminOnly };
