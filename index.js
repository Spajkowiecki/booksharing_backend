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

import {
  getAvailableBooks_DB,
  getBooksByOwner_DB,
  getBookById_DB,
  addBook_DB,
  updateBook_DB,
  removeBook_DB,
  countAvailableByIsbn_DB,
} from "./src/books/booksActionsDB.js";
import {
  validateBookData,
  cleanIsbn,
  isValidIsbn,
} from "./src/books/booksValidation.js";
import {
  getGoogleBookByIsbn,
  searchGoogleBooks,
} from "./src/books/googleBooks.js";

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

// SESSION config - cookie tylko po http na localhost, dlatego secure: false
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24, // 1 dzien
    },
  }),
);

app.get("/", (req, res) => {
  console.log("BOOKSHARING BACKEND IS LIVE");
  res.send("BOOKSHARING BACKEND IS LIVE");
});

//pomocnicza - jak id z adresu to nie liczba to od razu 400
function invalidIdResponse(res) {
  return res.status(400).json({
    response: false,
    book: null,
    error: "VALIDATION_ERROR",
    errors: ["Nieprawidłowe id książki"],
  });
}

// ==========================================
// USERS
// ==========================================

/* ENDPOINT REJESTRACJI */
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
    //Session - regenerate daje nowe ID sesji (session fixation)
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

/* ENDPOINT WYLOGOWANIA */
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

//ENDPOINT USERA - kto jest zalogowany
app.get("/api/users/me", requireAuth, async (req, res) => {
  // 1. ID z sesji (requireAuth juz sprawdzil ze jest)
  const userSessionID = req.session.loggedUserId;

  // 2. user z bazy po ID
  const result = await checkIfExistByID_DB(userSessionID);

  // 3. błąd bazy → 500
  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  // 4. usera nie ma w bazie → zniszcz sesję, 401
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

  // 5. user znaleziony → 200
  res.status(200).json(result);
});

/* USUWANIE KONTA */
// TODO: na ten moment bierze username i email z body, czyli zalogowany user
// moze usunac CUDZE konto!! poprawic przy ustawieniach -> id z sesji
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

// ==========================================
// KSIĄŻKI (BOOKS)
// ==========================================
// UWAGA na kolejnosc: /lookup, /google i /my MUSZA byc nad /:id,
// bo express sprawdza po kolei i "my" wzialby jako id

//KATALOG - dostępne książki alfabetycznie, public, np. /api/books?search=prus
app.get("/api/books", async (req, res) => {
  const search = req.query.search;

  const result = await getAvailableBooks_DB(search);

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

//PODGLĄD po ISBN - frontend pokazuje okladke i tytul zanim user zapisze ksiazke
//np. /api/books/lookup?isbn=9788373271890
app.get("/api/books/lookup", requireAuth, async (req, res) => {
  const isbn = cleanIsbn(req.query.isbn);

  if (!isValidIsbn(isbn)) {
    return res.status(400).json({
      response: false,
      book: null,
      error: "VALIDATION_ERROR",
      errors: ["ISBN musi mieć 10 albo 13 znaków"],
    });
  }

  const result = await getGoogleBookByIsbn(isbn);

  if (result.error === "GOOGLE_BOOK_NOT_FOUND") {
    return res.status(404).json(result);
  }

  if (result.error === "GOOGLE_API_ERROR") {
    // 502 = google nie dziala, a nie my
    return res.status(502).json(result);
  }

  res.status(200).json(result);
});

//CAŁY KSIĘGOZBIÓR - szukanie w google, public (bez logowania)
//np. /api/books/google?q=prus&field=author&page=0
//bez q = ksiazki "na czasie" (najnowsze polskie powiesci)
//kazda ksiazka dostaje availableCount = ile egzemplarzy jest dostepnych u nas
app.get("/api/books/google", async (req, res) => {
  const text = (req.query.q || "").trim();
  const field = req.query.field || "all";

  //strona od 0, jak ktos wpisze glupoty to biore 0
  let page = Number(req.query.page);
  if (Number.isNaN(page) || page < 0) {
    page = 0;
  }

  //20 na strone -> strona 2 zaczyna sie od 40. wyniku
  const result = await searchGoogleBooks(text, field, page * 20);

  if (result.error === "GOOGLE_API_ERROR") {
    return res.status(502).json(result);
  }

  //zbieram ISBN-y z wynikow i JEDNYM zapytaniem pytam baze ile ich mamy
  const isbns = [];
  for (let i = 0; i < result.books.length; i++) {
    if (result.books[i].isbn) {
      isbns.push(result.books[i].isbn);
    }
  }

  const countResult = await countAvailableByIsbn_DB(isbns);

  if (countResult.error === "DB_ERROR") {
    return res.status(500).json(countResult);
  }

  for (let i = 0; i < result.books.length; i++) {
    const isbn = result.books[i].isbn;
    result.books[i].availableCount = countResult.counts[isbn] || 0;

    //google nie ma okladki, a my mamy (np. z Open Library przy dodawaniu) -> biore nasza
    if (!result.books[i].coverUrl && countResult.covers[isbn]) {
      result.books[i].coverUrl = countResult.covers[isbn];
    }
  }

  res.status(200).json(result);
});

//MOJE KSIĄŻKI - tylko zalogowany, owner z sesji
app.get("/api/books/my", requireAuth, async (req, res) => {
  const result = await getBooksByOwner_DB(req.session.loggedUserId);

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

//JEDNA KSIĄŻKA po id
app.get("/api/books/:id", async (req, res) => {
  const bookId = Number(req.params.id);
  if (Number.isNaN(bookId)) {
    return invalidIdResponse(res);
  }

  const result = await getBookById_DB(bookId);

  if (result.error === "BOOK_NOT_FOUND") {
    return res.status(404).json(result);
  }

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

//DODANIE KSIĄŻKI - tylko po ISBN
//title/author/cover bierzemy z google, user daje isbn + oferte, opis, recenzje, ocene
app.post("/api/books", requireAuth, async (req, res) => {
  const { isbn, description, review, rating, offerType, price } = req.body;

  //1. walidacja danych z formularza
  const validation = validateBookData(
    { isbn, description, review, rating, offerType, price },
    true,
  );
  if (!validation.response) {
    return res.status(400).json(validation);
  }

  //2. CHECK w google czy ksiazka o takim ISBN istnieje
  const googleResult = await getGoogleBookByIsbn(cleanIsbn(isbn));

  if (googleResult.error === "GOOGLE_BOOK_NOT_FOUND") {
    return res.status(400).json(googleResult);
  }

  if (googleResult.error === "GOOGLE_API_ERROR") {
    return res.status(502).json(googleResult);
  }

  //3. skladamy ksiazke - dane z google + dane od usera
  const googleBook = googleResult.book;

  const newBook = {
    ownerId: req.session.loggedUserId,
    googleBooksId: googleBook.googleBooksId,
    title: googleBook.title,
    author: googleBook.author,
    coverUrl: googleBook.coverUrl,
    isbn: googleBook.isbn,
    description: description ? description.trim() : null, // stan egzemplarza
    review: review ? review.trim() : null, // recenzja usera
    rating: rating ? rating : null, // ocena 1-5
    offerType: offerType,
    price: offerType === "sell" ? price : null, // cena TYLKO przy sprzedazy
  };

  const result = await addBook_DB(newBook);

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(201).json(result);
});

//EDYCJA KSIĄŻKI - tylko owner
//title/author/isbn sa z google wiec ich nie ruszamy, tylko oferta/opis/recenzja/ocena
app.put("/api/books/:id", requireAuth, async (req, res) => {
  const bookId = Number(req.params.id);
  if (Number.isNaN(bookId)) {
    return invalidIdResponse(res);
  }

  //1. czy ksiazka istnieje
  const existing = await getBookById_DB(bookId);
  if (existing.error === "BOOK_NOT_FOUND") {
    return res.status(404).json(existing);
  }
  if (existing.error === "DB_ERROR") {
    return res.status(500).json(existing);
  }

  //2. czy to ksiazka zalogowanego usera (401 = kim jestes, 403 = nie twoje)
  if (existing.book.owner_id !== req.session.loggedUserId) {
    return res.status(403).json({
      response: false,
      book: null,
      error: "FORBIDDEN",
      errors: ["Możesz edytować tylko swoje książki"],
    });
  }

  //3. walidacja - bez isbn bo ksiazka juz jest
  const { description, review, rating, offerType, price } = req.body;
  const validation = validateBookData(
    { description, review, rating, offerType, price },
    false,
  );
  if (!validation.response) {
    return res.status(400).json(validation);
  }

  //4. zapis
  const result = await updateBook_DB(bookId, {
    description: description ? description.trim() : null,
    review: review ? review.trim() : null,
    rating: rating ? rating : null,
    offerType: offerType,
    price: offerType === "sell" ? price : null,
  });

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

//USUNIĘCIE KSIĄŻKI - tylko owner
app.delete("/api/books/:id", requireAuth, async (req, res) => {
  const bookId = Number(req.params.id);
  if (Number.isNaN(bookId)) {
    return invalidIdResponse(res);
  }

  const existing = await getBookById_DB(bookId);
  if (existing.error === "BOOK_NOT_FOUND") {
    return res.status(404).json(existing);
  }
  if (existing.error === "DB_ERROR") {
    return res.status(500).json(existing);
  }

  if (existing.book.owner_id !== req.session.loggedUserId) {
    return res.status(403).json({
      response: false,
      book: null,
      error: "FORBIDDEN",
      errors: ["Możesz usuwać tylko swoje książki"],
    });
  }

  const result = await removeBook_DB(bookId);

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

// ==========================================
// RESZTA
// ==========================================

app.use(express.static("public"));

app.locals = {
  title: "BookSharing Backend",
  email: "kontakt@patrykkarolczak.pl",
};

// listen na samym koncu, jak juz wszystkie endpointy sa zarejestrowane
app.listen(port, () => {
  console.log(`Booksharing App listening on: ${port}`);
});
