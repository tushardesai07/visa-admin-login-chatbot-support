require("dotenv").config({ override: true });

const express = require("express");
const cors = require("cors");

const userRoutes = require("./routes/userRoutes");
const chatbotRoutes = require("./routes/chatbotRoutes");
const authRoutes = require("./routes/authRoutes");

const app = express();

// CORS Configuration for Production
const corsOptions = {
    origin: process.env.FRONTEND_URL || "*", // Ideally, set FRONTEND_URL in .env (e.g., https://visahub.atlantechglobal.com)
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
};
app.use(cors(corsOptions));
app.use(express.json());

app.use("/api/users", userRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use("/api/auth", authRoutes);

app.get("/api/health", (req, res) => {
    res.json({ success: true, message: "Backend API is running" });
});

app.get("/api/health/db", async (req, res) => {
    try {
        const db = require("./config/db");
        await db.query("SELECT 1");
        res.json({ success: true, message: "Database connected successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Database connection failed" });
    }
});

app.get("/", (req, res) => {
    res.send("Backend Running...");
});

// Global error handler
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ message: "Internal server error" });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});