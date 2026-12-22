import {
  removeUser_DB,
  checkIfExistByID_DB,
} from "./src/users/usersActionsDB.js";
import "dotenv/config";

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
import session from "express-session";
import { requireAuth } from "./src/middleware/requireAuth.js";

const app = express();

app.use(express.json());
app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  }),
);
const port = 3000;

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24,
    },
  }),
);

app.get("/", (req, res) => {
  console.log("BOOKSHARING BACKEND IS LIVE");
  res.send("BOOKSHARING BACKEND IS LIVE");
});

app.post("/api/users/register", async (req, res) => {
  const { username, email, password } = req.body;
  const newUser = await registerUser(username, email, password);
  console.log("[REGISTER ENDPOINT]", newUser);
  let status = 201;

  if (
    newUser.error === "DUPLICATE_USER" ||
    newUser.error === "USER_ALREADY_EXISTS"
  ) {
    status = 409;
  }

  if (newUser.error === "VALIDATION_ERROR") {
    status = 400;
  }

  if (
    newUser.error === "HASH_ERROR" ||
    newUser.error === "DB_ERROR" ||
    newUser.error === "REGISTER_ERROR"
  ) {
    status = 500;
  }

  const myUsers = getUsers();

  console.log(`Lista uzytkowników &o`, myUsers);

  res.status(status).json(newUser);
});

/* ENDPOINT LOGOWANIA */
app.post("/api/users/login", async (req, res) => {
  const { email, password } = req.body;

  const loginResult = await loginUser(email, password);

  let status = 200;

  if (loginResult.error === "INVALID_CREDENTIALS") {
    status = 401;
  }

  if (loginResult.error === "LOGIN_ERROR" || loginResult.error === "DB_ERROR") {
    status = 500;
  }

  if (status === 200) {
    console.log(`Użytkownik ${email}: Zalogowano!`);
    //Session
    console.log("A");
    return req.session.regenerate((err) => {
      console.log("B");
      if (err) {
        return res.status(500).json({ error: "SESSION_ERROR" });
      }

      console.log("C");
      req.session.loggedUserId = loginResult.user.id;
      res.status(status).json(loginResult);
    });
  }

  res.status(status).json(loginResult);
});

app.listen(port, () => {
  console.log(`Booksharing App listening on: ${port}`);
});

app.use(express.static("public"));

app.locals = {
  title: "BookSharing Backend",
  email: "kontakt@patrykkarolczak.pl",
};

app.delete("/api/users/delete", requireAuth, async (req, res) => {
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

app.post("/api/users/logout", requireAuth, async (req, res) => {
  return req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({
        response: false,
        user: null,
        error: "SESSION_ERROR",
        errors: ["There is problem with session, logout"],
      });
    }

    res.clearCookie("connect.sid");

    res.status(200).json({
      response: true,
      user: null,
      error: null,
      errors: [],
    });
  });
});

//ENDPOINT USERA
app.get("/api/users/me", requireAuth, async (req, res) => {
  // 1. pobierz ID z sesji
  const userSessionID = req.session.loggedUserId;

  // 2. brak ID w sesji → 401

  // 3. pobierz użytkownika z bazy po ID
  const result = await checkIfExistByID_DB(userSessionID);

  // 4. błąd bazy → 500
  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  // 5. użytkownika nie ma w bazie → zniszcz sesję, 401
  if (result.error === "USER_NOT_FOUND") {
    return req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({
          response: false,
          user: null,
          error: "SESSION_ERROR",
          errors: ["There is problem with destroying the session"],
        });
      }

      res.status(401).json({
        response: false,
        user: null,
        error: "NOT_AUTHENTICATED",
        errors: ["Session is no longer valid, please log in again"],
      });
    });
  }

  // 6. użytkownik znaleziony → 200
  res.status(200).json(result);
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
