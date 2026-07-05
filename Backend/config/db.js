const mysql = require("mysql2/promise");


const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? parseInt(process.env.DB_PORT) : 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

const initializeDatabase = async () => {
    try {
        const connection = await db.getConnection();
        
        // 1. Create users table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                mobile VARCHAR(20),
                email VARCHAR(150),
                password VARCHAR(255),
                country VARCHAR(100),
                visa_center VARCHAR(150),
                consent_notifications TINYINT(1) DEFAULT 0,
                consent_marketing TINYINT(1) DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // 2. Create visa_applications table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS visa_applications (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT,
                application_number VARCHAR(50) UNIQUE NOT NULL,
                visa_type VARCHAR(100) NOT NULL,
                status VARCHAR(50) NOT NULL,
                biometric_location VARCHAR(100),
                biometric_date VARCHAR(100),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // 3. Create chat_messages table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS chat_messages (
                id INT AUTO_INCREMENT PRIMARY KEY,
                sender VARCHAR(10) NOT NULL,
                text TEXT NOT NULL,
                time VARCHAR(20) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // 4. Create admins table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS admins (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                email VARCHAR(150) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                role ENUM('admin', 'staff') DEFAULT 'staff',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // 5. Create chatbot_questions table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS chatbot_questions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                step_code VARCHAR(20) UNIQUE NOT NULL,
                question_text TEXT NOT NULL,
                field_name VARCHAR(50),
                input_type ENUM('text', 'email', 'phone', 'select', 'confirm') DEFAULT 'text',
                options LONGTEXT,
                validation_regex VARCHAR(255),
                next_step_code VARCHAR(20),
                fallback_step_code VARCHAR(20),
                is_active TINYINT(1) DEFAULT 1,
                sort_order INT DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // 6. Create chatbot_sessions table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS chatbot_sessions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                session_token VARCHAR(100) UNIQUE NOT NULL,
                user_id INT,
                current_step VARCHAR(20),
                status ENUM('in_progress', 'completed', 'abandoned') DEFAULT 'in_progress',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        `);

        // 7. Create chatbot_responses table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS chatbot_responses (
                id INT AUTO_INCREMENT PRIMARY KEY,
                session_id INT NOT NULL,
                step_code VARCHAR(20),
                question_text TEXT,
                answer_text TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // 8. Seed mock data if empty
        const [userRows] = await connection.query("SELECT * FROM users LIMIT 1");
        if (userRows.length === 0) {
            // Hash the default password before storing
            const bcrypt = require('bcryptjs');
            const hashed = await bcrypt.hash('password123', 10);
            await connection.query(`
                INSERT INTO users (name, email, password) 
                VALUES ('John Doe', 'john@example.com', ?)
            `, [hashed]);
            const [newUserRows] = await connection.query("SELECT id FROM users WHERE email = 'john@example.com'");
            const userId = newUserRows[0].id;
            
            await connection.query(`
                INSERT INTO visa_applications (user_id, application_number, visa_type, status, biometric_location, biometric_date)
                VALUES (?, '#VP-9023', 'UK Student Visa', 'APPROVED', 'London (LHR-1)', 'Oct 24, 2023')
            `, [userId]);
            console.log("Mock user and visa application seeded.");
        }

        // 9. Seed chatbot_questions if empty
        const [questionRows] = await connection.query("SELECT * FROM chatbot_questions LIMIT 1");
        if (questionRows.length === 0) {
            const questions = [
                ['1.2_name', 'What is your full name?', 'name', 'text', '^{2,100}$', '1.2_mobile', '1.2_name', 1],
                ['1.2_mobile', 'What is your mobile number (with country code)?', 'mobile', 'phone', '^(0-9){8,15}$', '1.2_email', '1.2_mobile', 2],
                ['1.2_email', 'What is your email address?', 'email', 'email', '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$', '1.2_country', '1.2_email', 3],
                ['1.2_country', 'Which country is your visa for?', 'country', 'text', '^{2,100}$', '1.2_center', '1.2_country', 4],
                ['1.2_center', 'Which visa center do you want to register for?', 'visa_center', 'text', '^{2,150}$', '1.4_consent', '1.2_center', 5],
                ['1.4_consent', 'Do you consent to receive notifications via WhatsApp?', 'consent_notifications', 'confirm', null, 'DONE', '1.4_consent', 6]
            ];

            for (const q of questions) {
                await connection.query(`
                    INSERT INTO chatbot_questions 
                    (step_code, question_text, field_name, input_type, validation_regex, next_step_code, fallback_step_code, sort_order)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `, q);
            }
            console.log("Chatbot questions seeded.");
        }

        console.log("Database initialized successfully.");
        connection.release();
    } catch (err) {
        console.error("Database initialization failed:", err.message);
    }
};

// Test the connection
db.getConnection()
    .then((connection) => {
        console.log("MySQL Connected successfully via Pool");
        connection.release();
        initializeDatabase();
    })
    .catch((err) => {
        console.error("Database connection pool failed:", err.message);
    });

module.exports = db;