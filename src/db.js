const { Pool } = require("pg");

// The database's address comes from the environment (Ark sets DATABASE_URL).
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set");
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS books (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      year INTEGER,
      available BOOLEAN NOT NULL DEFAULT TRUE
    );
    CREATE TABLE IF NOT EXISTS members (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      joined_at DATE NOT NULL DEFAULT CURRENT_DATE
    );
    CREATE TABLE IF NOT EXISTS borrowings (
      id SERIAL PRIMARY KEY,
      book_id INTEGER NOT NULL REFERENCES books(id),
      member_id INTEGER NOT NULL REFERENCES members(id),
      borrowed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      due_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '14 days',
      returned_at TIMESTAMPTZ
    );
    -- A borrowing is paid with Mobile Money first: it's lent once the
    -- payment succeeds.
    CREATE TABLE IF NOT EXISTS payments (
      reference UUID PRIMARY KEY,
      book_id INTEGER NOT NULL REFERENCES books(id),
      member_id INTEGER NOT NULL REFERENCES members(id),
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM books");
  if (rows[0].n > 0) return;
  await pool.query(`
    INSERT INTO books (title, author, year) VALUES
      ('Things Fall Apart', 'Chinua Achebe', 1958),
      ('Half of a Yellow Sun', 'Chimamanda Ngozi Adichie', 2006),
      ('Our Sister Killjoy', 'Ama Ata Aidoo', 1977),
      ('Petals of Blood', 'Ngũgĩ wa Thiong''o', 1977),
      ('So Long a Letter', 'Mariama Bâ', 1979),
      ('Our Lady of the Nile', 'Scholastique Mukasonga', 2012),
      ('Clean Code', 'Robert C. Martin', 2008),
      ('The Pragmatic Programmer', 'Andrew Hunt, David Thomas', 1999),
      ('Designing Data-Intensive Applications', 'Martin Kleppmann', 2017),
      ('Introduction to Algorithms', 'Cormen, Leiserson, Rivest, Stein', 2009),
      ('Eloquent JavaScript', 'Marijn Haverbeke', 2018),
      ('Database System Concepts', 'Silberschatz, Korth, Sudarshan', 2019);
    INSERT INTO members (name, email, phone, joined_at) VALUES
      ('Jean Paul Habimana', 'jp.habimana@example.com', '0788 412 907', '2025-09-08'),
      ('Claudine Ingabire', 'c.ingabire@example.com', '0788 530 214', '2025-09-08'),
      ('Kevin Iradukunda', 'k.iradukunda@example.com', '0789 116 482', '2025-10-14'),
      ('Ange Kayitesi', 'a.kayitesi@example.com', '0788 774 390', '2026-01-20'),
      ('Samuel Nshimiyimana', 's.nshimiyimana@example.com', '0789 203 655', '2026-02-03'),
      ('Joyeuse Umutoni', 'j.umutoni@example.com', '0788 961 038', '2026-03-11');
    INSERT INTO borrowings (book_id, member_id, borrowed_at, due_at) VALUES
      (9, 3, now() - interval '17 days', now() - interval '3 days'),
      (7, 1, now() - interval '30 days', now() - interval '16 days'),
      (2, 2, now() - interval '22 days', now() - interval '8 days'),
      (11, 4, now() - interval '5 days', now() + interval '9 days'),
      (6, 6, now() - interval '2 days', now() + interval '12 days');
    UPDATE books SET available = FALSE WHERE id IN (9, 7, 2, 11, 6);
  `);
}

// Runs fn inside one transaction: everything is saved, or nothing is.
async function transaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, migrate, transaction };
