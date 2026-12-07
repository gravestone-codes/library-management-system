// The pages, as small template functions. Every value is escaped.
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const daysLate = (d) => Math.max(1, Math.round((Date.now() - new Date(d)) / 86400000));
const initials = (name) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// Each book gets a cloth colour from its id, and a height from its title.
const CLOTHS = ["ochre", "teal", "plum", "brick", "navy", "olive", "slate", "rust"];
const cloth = (b) => CLOTHS[b.id % CLOTHS.length];
const height = (b) => Math.min(300, 170 + b.title.length * 3 + ((b.id * 13) % 30));

const NAV = [
  ["/", "Shelf"],
  ["/members", "Members"],
  ["/borrowing", "Borrowing"],
  ["/overdue", "Overdue"],
];

const page = (title, here, body) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} · Library management system</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=Literata:opsz,wght@7..72,500;7..72,600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <header class="top">
    <a class="brand" href="/"><span class="mark" aria-hidden="true"></span>Library management system</a>
    <nav>${NAV.map(([href, name]) => `<a href="${href}"${href === here ? ' aria-current="page"' : ""}>${name}</a>`).join("")}</nav>
  </header>
  <main>${body}</main>
</body>
</html>`;

const note = (text, tone = "ok") => (text ? `<p class="note ${tone}" role="status">${esc(text)}</p>` : "");

exports.shelf = (books, q, counts) =>
  page(
    "Shelf",
    "/",
    `<section class="intro">
      <div>
        <h1>The shelf</h1>
        <p class="lede">${counts.books} books, ${counts.out} out, <a href="/overdue">${counts.overdue} overdue</a>.</p>
      </div>
      <div class="actions">
        <form class="search" action="/" role="search">
          <input name="q" value="${esc(q)}" placeholder="Title or author" aria-label="Search books">
        </form>
        <a class="button" href="/books/new">Add a book</a>
      </div>
    </section>
    ${
      books.length === 0
        ? `<p class="empty">No book matches “${esc(q)}”. <a href="/">See them all</a></p>`
        : `<ol class="shelf">${books
            .map(
              (b) => `<li class="spine ${cloth(b)}${b.available ? "" : " out"}" style="--h:${height(b)}px">
                <a href="/books/${b.id}" title="${esc(b.title)}, ${esc(b.author)}">
                  <span class="spine-title">${esc(b.title)}</span>
                  <span class="spine-author">${esc(b.author.split(",")[0].split(" ").pop())}</span>
                </a>
              </li>`,
            )
            .join("")}</ol>
          <p class="legend"><span class="tab" aria-hidden="true"></span> Borrowed</p>`
    }`,
  );

exports.book = (b, current, members, q) => {
  const messages = {
    borrowed: ["Borrowed. It's due back in 14 days.", "ok"],
    returned: ["Returned. It's back on the shelf.", "ok"],
    added: ["Added to the shelf.", "ok"],
    out: ["This book is already out. It can be borrowed once it's back.", "bad"],
    member: ["Choose who is borrowing it.", "bad"],
  };
  const key = q.borrowed ? "borrowed" : q.returned ? "returned" : q.added ? "added" : q.error;
  const [text, tone] = messages[key] || [];
  return page(
    b.title,
    "/",
    `<a class="back" href="/">← The shelf</a>
    <article class="book">
      <div class="cover ${cloth(b)}" aria-hidden="true"><span>${esc(b.title)}</span></div>
      <div class="details">
        <h1>${esc(b.title)}</h1>
        <p class="lede">${esc(b.author)}${b.year ? `, ${b.year}` : ""}</p>
        ${note(text, tone)}
        ${
          current
            ? `<div class="status out">
                <p><strong>Out</strong> with ${esc(current.name)}, due ${day(current.due_at)}${new Date(current.due_at) < new Date() ? ` <span class="late">${daysLate(current.due_at)} days late</span>` : ""}.</p>
                <form method="post" action="/borrowings/${current.id}/return"><button class="button">Mark returned</button></form>
              </div>`
            : `<form class="borrow" method="post" action="/books/${b.id}/borrow">
                <label>Borrowed by
                  <select name="member" required>
                    <option value="">Choose a member</option>
                    ${members.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}
                  </select>
                </label>
                <button class="button">Borrow</button>
              </form>`
        }
      </div>
    </article>`,
  );
};

exports.newBook = (q) =>
  page(
    "Add a book",
    "/",
    `<a class="back" href="/">← The shelf</a>
    <h1>Add a book</h1>
    ${q.error ? note("A book needs a title and an author.", "bad") : ""}
    <form class="card form" method="post" action="/books">
      <label>Title <input name="title" required></label>
      <label>Author <input name="author" required></label>
      <label>Year <input name="year" inputmode="numeric" placeholder="Optional"></label>
      <button class="button">Add to the shelf</button>
    </form>`,
  );

exports.members = (members, q) =>
  page(
    "Members",
    "/members",
    `<section class="intro"><div><h1>Members</h1><p class="lede">${members.length} people can borrow.</p></div></section>
    ${q.added ? note("Member added.") : ""}
    ${q.error === "taken" ? note("Someone already uses that email.", "bad") : q.error ? note("A member needs a name and an email.", "bad") : ""}
    <div class="split">
      <ul class="people">${members
        .map(
          (m) => `<li>
            <span class="face" aria-hidden="true">${initials(m.name)}</span>
            <span class="who"><strong>${esc(m.name)}</strong><small>${esc(m.email)}</small></span>
            <span class="holding">${m.holding ? `${m.holding} borrowed` : "—"}${m.late ? ` <span class="late">${m.late} late</span>` : ""}</span>
          </li>`,
        )
        .join("")}</ul>
      <form class="card form" method="post" action="/members">
        <h2>New member</h2>
        <label>Name <input name="name" required></label>
        <label>Email <input name="email" type="email" required></label>
        <button class="button">Add member</button>
      </form>
    </div>`,
  );

const table = (rows, back) => `<table class="list">
  <thead><tr><th>Book</th><th>Member</th><th>Due</th><th></th></tr></thead>
  <tbody>${rows
    .map(
      (r) => `<tr>
        <td><a href="/books/${r.book_id}">${esc(r.title)}</a><small>${esc(r.author)}</small></td>
        <td>${esc(r.name)}</td>
        <td>${day(r.due_at)}${new Date(r.due_at) < new Date() ? ` <span class="late">${daysLate(r.due_at)} days late</span>` : ""}</td>
        <td class="end"><form method="post" action="/borrowings/${r.id}/return"><input type="hidden" name="back" value="${back}"><button class="link">Returned</button></form></td>
      </tr>`,
    )
    .join("")}</tbody></table>`;

exports.borrowing = (rows) =>
  page(
    "Borrowing",
    "/borrowing",
    `<section class="intro"><div><h1>Borrowing</h1><p class="lede">${rows.length} books are out, soonest due first.</p></div></section>
    ${rows.length ? table(rows, "/borrowing") : `<p class="empty">Every book is on the shelf.</p>`}`,
  );

exports.overdue = (rows) =>
  page(
    "Overdue",
    "/overdue",
    `<section class="intro"><div><h1>Overdue</h1><p class="lede">${rows.length ? `${rows.length} books should be back by now.` : "Nothing is overdue."}</p></div></section>
    ${rows.length ? table(rows, "/overdue") : ""}`,
  );

exports.notFound = () =>
  page("Not found", "", `<h1>Not on the shelf</h1><p class="lede">That page doesn't exist. <a href="/">Back to the shelf</a></p>`);

exports.failed = () =>
  page("Something went wrong", "", `<h1>Something went wrong</h1><p class="lede">Try again in a moment.</p>`);
