const db = require("../config/db");

exports.getUsers = async (req, res) => {
    try {
        const [rows] = await db.query("SELECT * FROM users");

        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({
            message: err.message
        });
    }
};