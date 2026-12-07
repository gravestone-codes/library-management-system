const express = require("express");
const { pool, transaction } = require("../db");
const momo = require("../momo");
const views = require("../views");

const router = express.Router();

// Borrowing costs a fee, paid with Mobile Money.
const FEE = parseInt(process.env.BORROWING_FEE, 10) || 500;

// Borrow, step 1: check the book is in, then ask the member's phone to pay.
// Nothing is lent yet: the member has to approve on their phone first.
router.post("/books/:id/borrow", async (req, res, next) => {
  const memberId = parseInt(req.body.member, 10);
  if (!memberId) return res.redirect(`/books/${req.params.id}?error=member`);
  try {
    const book = (await pool.query("SELECT * FROM books WHERE id = $1", [req.params.id])).rows[0];
    const member = (await pool.query("SELECT * FROM members WHERE id = $1", [memberId])).rows[0];
    if (!book || !member) return res.redirect(`/books/${req.params.id}?error=member`);
    if (!book.available) return res.redirect(`/books/${book.id}?error=out`);
    const reference = await momo.requestToPay({
      amount: FEE,
      phone: member.phone,
      message: `Borrowing: ${book.title}`.slice(0, 160),
    });
    await pool.query(
      "INSERT INTO payments (reference, book_id, member_id, amount) VALUES ($1, $2, $3, $4)",
      [reference, book.id, member.id, FEE],
    );
    res.redirect(`/payments/${reference}`);
  } catch (err) {
    console.error(err);
    res.redirect(`/books/${req.params.id}?error=payment`);
  }
});

// Borrow, step 2: wait for the member's answer. Only a SUCCESSFUL payment
// lends the book, checking again (in one transaction) that it's still in.
router.get("/payments/:reference", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT payments.*, books.title, members.name, members.phone FROM payments
       JOIN books ON books.id = payments.book_id JOIN members ON members.id = payments.member_id
       WHERE reference = $1`,
      [req.params.reference],
    );
    const p = rows[0];
    if (!p) return res.status(404).send(views.notFound());
    if (p.status === "PENDING") {
      const answer = await momo.status(p.reference);
      if (answer.status === "SUCCESSFUL") {
        const lent = await transaction(async (db) => {
          await db.query("UPDATE payments SET status = 'SUCCESSFUL' WHERE reference = $1", [p.reference]);
          const { rowCount } = await db.query("UPDATE books SET available = FALSE WHERE id = $1 AND available", [p.book_id]);
          if (rowCount === 0) return false;
          await db.query("INSERT INTO borrowings (book_id, member_id) VALUES ($1, $2)", [p.book_id, p.member_id]);
          return true;
        });
        return res.redirect(`/books/${p.book_id}?${lent ? "borrowed=1" : "error=taken"}`);
      }
      if (answer.status === "FAILED") {
        await pool.query("UPDATE payments SET status = 'FAILED', reason = $2 WHERE reference = $1", [p.reference, answer.reason || null]);
        return res.redirect(`/books/${p.book_id}?declined=${encodeURIComponent(answer.reason || "")}`);
      }
      return res.send(views.waiting(p, FEE));
    }
    res.redirect(`/books/${p.book_id}`);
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

module.exports = { router, FEE };
