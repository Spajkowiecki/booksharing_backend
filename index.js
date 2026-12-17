import { removeUser_DB } from "./src/users/usersActionsDB.js";

import {
  registerUser,
  getUserByUserName,
  getUsers,
  getUserByEmail,
  getUserByID,
  updateUser,
  removeUserByID,
  loginUser,
} from "./src/users/users.js";

import express from "express";
import cors from "cors";

const app = express();

app.use(express.json());
app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  }),
);
const port = 3000;

app.get("/", (req, res) => {
  console.log("BOOKSHARING BACKEND IS LIVE");
  res.send("BOOKSHARING BACKEND IS LIVE");
});

app.post("/api/users/register", async (req, res) => {
  const { username, email, password } = req.body;
  const newUser = await registerUser(username, email, password);
  console.log("[REGISTER ENDPOINT]", newUser);
  let status = 201;

  if (newUser.error === "DUPLICATE_USER") {
    status = 409;
  }

  if (newUser.error === "VALIDATION_ERROR") {
    status = 400;
  }

  if (newUser.error === "HASH_ERROR") {
    status = 500;
  }

  const myUsers = getUsers();

  console.log(`Lista uzytkowników &o`, myUsers);

  res.status(status).json(newUser);
});

/* ENDPOINT LOGOWANIA */
app.post("/api/users/login", async (req, res) => {
  const { email, password } = req.body;

  const user = await loginUser(email, password);

  let status = 200;

  if (user.error === "INVALID_CREDENTIALS") {
    status = 401;
  }

  if (user.error === "LOGIN_ERROR" || user.error === "DB_ERROR") {
    status = 500;
  }

  if (status === 200) {
    console.log(`Użytkownik ${email}: Zalogowano!`);
  }

  res.status(status).json(user);
});

app.listen(port, () => {
  console.log(`Booksharing App listening on: ${port}`);
});

app.use(express.static("public"));

app.locals = {
  title: "BookSharing Backend",
  email: "kontakt@patrykkarolczak.pl",
};

app.delete("/api/users/delete", async (req, res) => {
  const { username, email } = req.body;

  const result = await removeUser_DB({ username, email });

  let status = 200;

  if (result.error === "USER_NOT_FOUND") {
    status = 404;
  }

  if (result.error === "DELETE_ERROR") {
    status = 500;
  }

  res.status(status).json(result);
});

// const user1 = addUser(
//   "BookLover_23",
//   "booklover23@example.com",
//   "BookFlow!2026",
// );

// console.log(user1);
// console.log(getUsers());
// const user1 = addUser("Spajkowiecki", "lubiePlacki123", "kontakt@chujownia.pl");
// const user2 = addUser("Karolek", "karolek123", "karolek@chujownia.pl");
// const user3 = addUser("Janek", "janek123", "janek@chujownia.pl");
// const user4 = addUser("Andrzejek", "andrzejek123", "andrzejek@chujownia.pl");

// //const users = getUsers();

// const user = getUserByEmail("janek@chujownia.pl");

// const modifiedUser = getUserByID(user.id);

// const newUser = updateUser(modifiedUser.id, {
//   username: "Mateusz",
// });

// console.log(`Użytkownik przed zmianą %o, po zmianie %s`, user, newUser);

// removeUserByID(user1.id);

// console.error(`Użytkownicy po zmianie modyfikacji tablicy: `, getUsers());
