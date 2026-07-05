const db = require("../config/db");

// Get all chat history from MySQL
exports.getChatHistory = async (req, res) => {
    try {
        const [rows] = await db.query("SELECT * FROM chat_messages ORDER BY id ASC");
        res.json(rows);
    } catch (err) {
        console.error("Database connection failed during history fetch:", err);
        res.status(500).json({ message: `Database Connection Failed: ${err.message}` });
    }
};

// Handle a new incoming chat message with session step tracking in MySQL
exports.handleMessage = async (req, res) => {
    try {
        const { text, sessionToken } = req.body;
        if (!text || !text.trim()) {
            return res.status(400).json({ message: "Message content is required" });
        }

        const currentTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const token = sessionToken || `sess_${Date.now()}`;

        // 1. Log the user's message to MySQL chat_messages table
        const [userMsgResult] = await db.query(
            "INSERT INTO chat_messages (sender, text, time) VALUES (?, ?, ?)",
            ["user", text, currentTime]
        );
        const userMsg = {
            id: userMsgResult.insertId,
            sender: "user",
            text,
            time: currentTime
        };

        // Helper to log bot message to MySQL chat_messages table
        const logBotMessage = async (msgText) => {
            const [result] = await db.query(
                "INSERT INTO chat_messages (sender, text, time) VALUES (?, ?, ?)",
                ["bot", msgText, currentTime]
            );
            return {
                id: result.insertId,
                sender: "bot",
                text: msgText,
                time: currentTime
            };
        };

        // 2. Fetch Active Session from MySQL
        const [sessions] = await db.query(
            "SELECT * FROM chatbot_sessions WHERE session_token = ? AND status = 'in_progress' LIMIT 1",
            [token]
        );

        let activeSession = sessions[0];

        // 3. If no active session, start a new one and ask the first question
        if (!activeSession) {
            // Create a new session in progress starting at 1.2_name
            await db.query(
                "INSERT INTO chatbot_sessions (session_token, current_step, status) VALUES (?, ?, ?)",
                [token, '1.2_name', 'in_progress']
            );

            // Get first question text from chatbot_questions table
            const [questions] = await db.query("SELECT * FROM chatbot_questions WHERE step_code = '1.2_name' LIMIT 1");
            if (questions.length === 0) {
                return res.status(404).json({ message: "Database Error: Question '1.2_name' not found in chatbot_questions table." });
            }
            const firstQuestion = questions[0].question_text;
            
            const botMsg = await logBotMessage(firstQuestion);
            return res.json({ userMessage: userMsg, botMessage: botMsg, sessionToken: token });
        }

        // 4. Process the current step response
        const currentStep = activeSession.current_step;
        const [questions] = await db.query("SELECT * FROM chatbot_questions WHERE step_code = ? LIMIT 1", [currentStep]);
        
        if (questions.length === 0) {
            // Session step is invalid, mark abandoned
            await db.query("UPDATE chatbot_sessions SET status = 'abandoned' WHERE id = ?", [activeSession.id]);
            return res.status(400).json({ message: `Database Error: Step '${currentStep}' has no matching question definition.` });
        }

        const question = questions[0];

        // Validate user input against regex rule
        let isValid = true;
        if (question.validation_regex) {
            try {
                if (question.input_type === 'confirm') {
                    isValid = ['yes', 'no', 'y', 'n', 'agree', 'consent'].some(word => text.toLowerCase().includes(word));
                } else {
                    const regex = new RegExp(question.validation_regex);
                    isValid = regex.test(text);
                }
            } catch (err) {
                console.error("Regex validation error:", err);
            }
        }

        if (!isValid) {
            const botMsg = await logBotMessage(`Invalid input format. ${question.question_text}`);
            return res.json({ userMessage: userMsg, botMessage: botMsg, sessionToken: token });
        }

        // Save answer in chatbot_responses table
        await db.query(
            "INSERT INTO chatbot_responses (session_id, step_code, question_text, answer_text) VALUES (?, ?, ?, ?)",
            [activeSession.id, currentStep, question.question_text, text]
        );

        const nextStep = question.next_step_code;

        if (nextStep === 'DONE') {
            // Mark session as completed in MySQL
            await db.query("UPDATE chatbot_sessions SET status = 'completed' WHERE id = ?", [activeSession.id]);

            // Retrieve all answers for this session
            const [responses] = await db.query(
                "SELECT * FROM chatbot_responses WHERE session_id = ?",
                [activeSession.id]
            );

            // Populate user structure
            const userData = {
                name: '',
                mobile: '',
                email: '',
                country: '',
                visa_center: '',
                consent_notifications: 0
            };

            responses.forEach(r => {
                if (r.step_code === '1.2_name') userData.name = r.answer_text;
                if (r.step_code === '1.2_mobile') userData.mobile = r.answer_text;
                if (r.step_code === '1.2_email') userData.email = r.answer_text;
                if (r.step_code === '1.2_country') userData.country = r.answer_text;
                if (r.step_code === '1.2_center') userData.visa_center = r.answer_text;
                if (r.step_code === '1.4_consent') {
                    userData.consent_notifications = ['yes', 'y', 'agree'].some(w => r.answer_text.toLowerCase().includes(w)) ? 1 : 0;
                }
            });

            // Save user details into the main users table
            await db.query(`
                INSERT INTO users (name, mobile, email, country, visa_center, consent_notifications)
                VALUES (?, ?, ?, ?, ?, ?)
            `, [userData.name, userData.mobile, userData.email, userData.country, userData.visa_center, userData.consent_notifications]);

            const successMsg = `Thank you, ${userData.name}! Your details have been stored successfully in the database.`;
            const botMsg = await logBotMessage(successMsg);

            // Reset token to null so next message initiates a new session
            return res.json({ userMessage: userMsg, botMessage: botMsg, sessionToken: null });
        } else {
            // Update the session's step to the next code
            await db.query(
                "UPDATE chatbot_sessions SET current_step = ? WHERE id = ?",
                [nextStep, activeSession.id]
            );

            // Fetch and ask the next question
            const [nextQuestions] = await db.query("SELECT * FROM chatbot_questions WHERE step_code = ? LIMIT 1", [nextStep]);
            if (nextQuestions.length === 0) {
                return res.status(404).json({ message: `Database Error: Question step '${nextStep}' not defined in chatbot_questions.` });
            }
            const nextQuestionText = nextQuestions[0].question_text;

            const botMsg = await logBotMessage(nextQuestionText);
            return res.json({ userMessage: userMsg, botMessage: botMsg, sessionToken: token });
        }

    } catch (err) {
        console.error("Database connection failed during message handling:", err);
        res.status(500).json({ message: `Database Connection Failed: ${err.message}` });
    }
};

// Clear chat history in MySQL
exports.clearChatHistory = async (req, res) => {
    try {
        await db.query("TRUNCATE TABLE chat_messages");
        await db.query("DELETE FROM chatbot_responses");
        await db.query("DELETE FROM chatbot_sessions");
        res.json({ message: "Chat history cleared successfully" });
    } catch (err) {
        console.error("Database connection failed during clear history:", err);
        res.status(500).json({ message: `Database Connection Failed: ${err.message}` });
    }
};
