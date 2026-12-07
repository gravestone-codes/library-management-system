const express = require("express");
const path = require("path");
const { migrate } = require("./db");
const views = require("./views");

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "..", "public")));
app.use(require("./routes/books"));
app.use(require("./routes/members"));
app.use(require("./routes/borrowing").router);

app.use((req, res) => res.status(404).send(views.notFound()));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send(views.failed());
});

const port = process.env.PORT || 3000;
migrate()
  .then(() => app.listen(port, () => console.log(`Library on port ${port}`)))
  .catch((err) => {
    console.error("Could not prepare the database:", err);
    process.exit(1);
  });
