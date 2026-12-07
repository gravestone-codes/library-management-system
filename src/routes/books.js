const express = require("express");
const { pool } = require("../db");
const views = require("../views");
const { FEE } = require("./borrowing");

const router = express.Router();

// The shelf: every book, or those matching a search.
router.get("/", async (req, res, next) => {
  try {
    const q = (req.query.q || "").trim();
    const { rows } = await pool.query(
      `SELECT * FROM books
       WHERE $1 = '' OR title ILIKE '%' || $1 || '%' OR author ILIKE '%' || $1 || '%'
       ORDER BY title`,
      [q],
    );
    const counts = await pool.query(`
      SELECT
        (SELECT count(*) FROM books)::int AS books,
        (SELECT count(*) FROM borrowings WHERE returned_at IS NULL)::int AS out,
        (SELECT count(*) FROM borrowings WHERE returned_at IS NULL AND due_at < now())::int AS overdue
    `);
    res.send(views.shelf(rows, q, counts.rows[0]));
  } catch (err) {
    next(err);
  }
});

router.get("/books/new", (req, res) => res.send(views.newBook(req.query)));

router.post("/books", async (req, res, next) => {
  const title = (req.body.title || "").trim();
  const author = (req.body.author || "").trim();
  const year = parseInt(req.body.year, 10) || null;
  if (!title || !author) return res.redirect("/books/new?error=missing");
  try {
    const { rows } = await pool.query(
      "INSERT INTO books (title, author, year) VALUES ($1, $2, $3) RETURNING id",
      [title, author, year],
    );
    res.redirect(`/books/${rows[0].id}?added=1`);
  } catch (err) {
    next(err);
  }
});

router.get("/books/:id", async (req, res, next) => {
  try {
    const { rows } = await pool.query("SELECT * FROM books WHERE id = $1", [req.params.id]);
    if (!rows.length) return res.status(404).send(views.notFound());
    const current = await pool.query(
      `SELECT borrowings.*, members.name FROM borrowings
       JOIN members ON members.id = borrowings.member_id
       WHERE book_id = $1 AND returned_at IS NULL`,
      [req.params.id],
    );
    const members = await pool.query("SELECT id, name FROM members ORDER BY name");
    res.send(views.book(rows[0], current.rows[0], members.rows, req.query, FEE));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
