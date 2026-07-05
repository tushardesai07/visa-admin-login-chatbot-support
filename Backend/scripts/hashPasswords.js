// scripts/hashPasswords.js
// Run this script to hash any plain‑text passwords that may exist in the `users` table.
// Useful after migrating from a legacy seed where passwords were stored in clear text.

const mysql = require('mysql2/promise');
require('dotenv').config({ path: '../Backend/.env' });
const bcrypt = require('bcryptjs');

(async () => {
  try {
    const db = mysql.createPool({
      host: process.env.DB_HOST,
      port: process.env.DB_PORT ? parseInt(process.env.DB_PORT) : 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 5,
      queueLimit: 0,
    });

    const [users] = await db.query('SELECT id, password FROM users');
    for (const u of users) {
      if (!u.password) continue; // skip null
      // If password already looks like a bcrypt hash, skip (starts with $2a/$2b/$2y)
      if (u.password.startsWith('$2')) continue;
      const hashed = await bcrypt.hash(u.password, 10);
      await db.query('UPDATE users SET password = ? WHERE id = ?', [hashed, u.id]);
      console.log(`Hashed password for user id ${u.id}`);
    }
    console.log('All done.');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
})();
