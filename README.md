# Library management system

Books on a shelf, members, borrowing and returning, and the librarian's list of what is overdue. Borrowing costs 500 RWF, paid with Mobile Money: the book is lent once the member approves on their phone.

Built with Node.js, Express and PostgreSQL.

## Run it

```sh
npm install
DATABASE_URL=postgres://user:password@localhost:5432/library npm start
```

Mobile Money (MTN MoMo Collection API) reads `MOMO_BASE_URL`,
`MOMO_TARGET_ENVIRONMENT`, `MOMO_CURRENCY`, `MOMO_COLLECTION_SUBSCRIPTION_KEY`,
`MOMO_COLLECTION_API_USER` and `MOMO_COLLECTION_API_KEY` from the environment.
`BORROWING_FEE` changes the fee (500 RWF).

The tables and some books are created the first time it starts. Open http://localhost:3000.

## Pages

- **Shelf**: every book, search by title or author, add a book
- **Members**: who can borrow, add a member
- **Borrowing**: what is out, soonest due first
- **Overdue**: what should be back by now
