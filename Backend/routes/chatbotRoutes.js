const express = require("express");
const router = express.Router();
const { getChatHistory, handleMessage, clearChatHistory } = require("../controllers/chatbotController");

router.get("/history", getChatHistory);
router.post("/message", handleMessage);
router.delete("/clear", clearChatHistory);

module.exports = router;
