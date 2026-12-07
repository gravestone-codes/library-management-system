# Library management system

Books on a shelf, members, borrowing and returning, and the librarian's list of what is overdue.

Built with Node.js, Express and PostgreSQL.

## Run it

```sh
npm install
DATABASE_URL=postgres://user:password@localhost:5432/library npm start
```

The tables and some books are created the first time it starts. Open http://localhost:3000.

## Pages

- **Shelf**: every book, search by title or author, add a book
- **Members**: who can borrow, add a member
- **Borrowing**: what is out, soonest due first
- **Overdue**: what should be back by now
