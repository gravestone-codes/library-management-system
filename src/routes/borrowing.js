const express = require("express");
const { pool, transaction } = require("../db");
const views = require("../views");

const router = express.Router();

// Borrow: the server checks the book is in, in the same transaction that
// lends it, so two people can't borrow the same copy.
router.post("/books/:id/borrow", async (req, res, next) => {
  const member = parseInt(req.body.member, 10);
  if (!member) return res.redirect(`/books/${req.params.id}?error=member`);
  try {
    const lent = await transaction(async (db) => {
      const { rowCount } = await db.query(
        "UPDATE books SET available = FALSE WHERE id = $1 AND available",
        [req.params.id],
      );
      if (rowCount === 0) return false;
      await db.query("INSERT INTO borrowings (book_id, member_id) VALUES ($1, $2)", [
        req.params.id,
        member,
      ]);
      return true;
    });
    res.redirect(`/books/${req.params.id}?${lent ? "borrowed=1" : "error=out"}`);
  } catch (err) {
    next(err);
  }
});

// Return: close the borrowing and put the book back, together.
router.post("/borrowings/:id/return", async (req, res, next) => {
  try {
    const bookId = await transaction(async (db) => {
      const { rows } = await db.query(
        "UPDATE borrowings SET returned_at = now() WHERE id = $1 AND returned_at IS NULL RETURNING book_id",
        [req.params.id],
      );
      if (!rows.length) return null;
      await db.query("UPDATE books SET available = TRUE WHERE id = $1", [rows[0].book_id]);
      return rows[0].book_id;
    });
    res.redirect(req.body.back || (bookId ? `/books/${bookId}?returned=1` : "/borrowing"));
  } catch (err) {
    next(err);
  }
});

const listing = `
  SELECT borrowings.*, books.title, books.author, members.name
  FROM borrowings
  JOIN books ON books.id = borrowings.book_id
  JOIN members ON members.id = borrowings.member_id
  WHERE borrowings.returned_at IS NULL`;

router.get("/borrowing", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`${listing} ORDER BY borrowings.due_at`);
    res.send(views.borrowing(rows));
  } catch (err) {
    next(err);
  }
});

// What is overdue, for the librarian.
router.get("/overdue", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`${listing} AND borrowings.due_at < now() ORDER BY books.title`);
    res.send(views.overdue(rows));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
