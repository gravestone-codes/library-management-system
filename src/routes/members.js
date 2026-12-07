const express = require("express");
const { pool } = require("../db");
const views = require("../views");

const router = express.Router();

router.get("/members", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT members.*,
        count(borrowings.id) FILTER (WHERE borrowings.returned_at IS NULL)::int AS holding,
        count(borrowings.id) FILTER (WHERE borrowings.returned_at IS NULL AND borrowings.due_at < now())::int AS late
      FROM members LEFT JOIN borrowings ON borrowings.member_id = members.id
      GROUP BY members.id ORDER BY members.name`);
    res.send(views.members(rows, req.query));
  } catch (err) {
    next(err);
  }
});

router.post("/members", async (req, res, next) => {
  const name = (req.body.name || "").trim();
  const email = (req.body.email || "").trim().toLowerCase();
  if (!name || !email.includes("@")) return res.redirect("/members?error=missing");
  try {
    await pool.query("INSERT INTO members (name, email) VALUES ($1, $2)", [name, email]);
    res.redirect("/members?added=1");
  } catch (err) {
    if (err.code === "23505") return res.redirect("/members?error=taken");
    next(err);
  }
});

module.exports = router;
