const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "visahub_secret_key_2024";

// ─── USER LOGIN ────────────────────────────────────────────────
// POST /api/auth/user/login
exports.userLogin = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required." });
        }

        const [rows] = await db.query("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
        if (rows.length === 0) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        const user = rows[0];

        // If user has no password (registered via chatbot), reject login
        if (!user.password) {
            return res.status(401).json({ message: "This account has no password set. Please contact support." });
        }

        // Support legacy plain‑text passwords (e.g., from old seed data)
        let isMatch;
        if (typeof user.password === 'string' && user.password.startsWith('$2')) {
            // bcrypt hash
            isMatch = await bcrypt.compare(password, user.password);
        } else {
            // fallback to plain comparison
            isMatch = password === user.password;
        }
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        const token = jwt.sign(
            { id: user.id, email: user.email, role: "user" },
            JWT_SECRET,
            { expiresIn: "7d" }
        );

        res.json({
            message: "Login successful.",
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: "user"
            }
        });
    } catch (err) {
        console.error("User login error:", err);
        res.status(500).json({ message: `Database Error: ${err.message}` });
    }
};

// ─── USER REGISTER ─────────────────────────────────────────────
// POST /api/auth/user/register
exports.userRegister = async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({ message: "Name, email, and password are required." });
        }

        const [existing] = await db.query("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
        if (existing.length > 0) {
            return res.status(409).json({ message: "An account with this email already exists." });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        // Insert new user and get the inserted id
        const [result] = await db.query(
            "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
            [name, email, hashedPassword]
        );
        const userId = result.insertId;

        // Generate JWT token for the newly created user
        const token = jwt.sign(
            { id: userId, email, role: "user" },
            JWT_SECRET,
            { expiresIn: "7d" }
        );

        // Return token and minimal user info
        res.status(201).json({
            message: "Account created successfully.",
            token,
            user: { id: userId, name, email }
        });
    } catch (err) {
        console.error("User register error:", err);
        res.status(500).json({ message: `Database Error: ${err.message}` });
    }
};

// ─── ADMIN LOGIN ───────────────────────────────────────────────
// POST /api/auth/admin/login
exports.adminLogin = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required." });
        }

        const [rows] = await db.query("SELECT * FROM admins WHERE email = ? LIMIT 1", [email]);
        if (rows.length === 0) {
            return res.status(401).json({ message: "Invalid admin credentials." });
        }

        const admin = rows[0];
        const isMatch = await bcrypt.compare(password, admin.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid admin credentials." });
        }

        const token = jwt.sign(
            { id: admin.id, email: admin.email, role: admin.role },
            JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.json({
            message: "Admin login successful.",
            token,
            user: {
                id: admin.id,
                name: admin.name,
                email: admin.email,
                role: admin.role
            }
        });
    } catch (err) {
        console.error("Admin login error:", err);
        res.status(500).json({ message: `Database Error: ${err.message}` });
    }
};

// ─── GET CURRENT USER (Token verification) ─────────────────────
// GET /api/auth/me  (protected)
exports.getMe = async (req, res) => {
    try {
        const { id, role } = req.user;
        let user;

        if (role === "user") {
            const [rows] = await db.query("SELECT id, name, email, country, visa_center, created_at FROM users WHERE id = ? LIMIT 1", [id]);
            user = rows[0];
        } else {
            const [rows] = await db.query("SELECT id, name, email, role, created_at FROM admins WHERE id = ? LIMIT 1", [id]);
            user = rows[0];
        }

        if (!user) return res.status(404).json({ message: "User not found." });

        res.json({ ...user, role });
    } catch (err) {
        console.error("Get me error:", err);
        res.status(500).json({ message: `Database Error: ${err.message}` });
    }
};
