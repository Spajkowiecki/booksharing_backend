import {
  removeUser_DB,
  checkIfExistByID_DB,
  updateCity_DB,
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
  getUserLibrary_DB,
} from "./src/books/booksActionsDB.js";
import {
  getRequestById_DB,
  getIncomingRequests_DB,
  getOutgoingRequests_DB,
  addRequest_DB,
  changeRequestStatus_DB,
  countActiveRequests_DB,
  countIncomingPending_DB,
} from "./src/requests/requestsActionsDB.js";

//max tyle aktywnych prosb (pending + accepted) na jednego usera
const MAX_ACTIVE_REQUESTS = 3;
import { checkStatusChange } from "./src/requests/requestsRules.js";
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
import { createServer } from "node:http";
import fs from "node:fs";
import path from "node:path";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./src/database/database.js";
import { Server } from "socket.io";
import { requireAuth } from "./src/middleware/requireAuth.js";
import { setupChat, isParticipant } from "./src/chat/chatSocket.js";
import { getMessages_DB } from "./src/chat/messagesActionsDB.js";

const app = express();

//NA RENDERZE NODE_ENV=production, lokalnie nie ma tej zmiennej
const isProduction = process.env.NODE_ENV === "production";

//skad moze przychodzic front - lokalnie vite (5173), na produkcji ten sam adres co backend
const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";

//Render stoi za proxy (HTTPS konczy sie na nim) - bez tego cookie "secure" by nie dzialalo
app.set("trust proxy", 1);

//SERWER HTTP robie sam (a nie app.listen), bo Socket.IO musi sie podpiac pod ten sam serwer
const server = createServer(app);

app.use(express.json());
app.use(
  cors({
    origin: frontendUrl,
    credentials: true,
  }),
);
//Render sam podaje port w zmiennej PORT, lokalnie 3000
const port = process.env.PORT || 3000;

// SESSION config
//SESJE W BAZIE (tabela "session"), a nie w pamieci serwera -> restart / uspienie Rendera nie wylogowuje
//secure: true tylko na produkcji (HTTPS), lokalnie jest zwykle http
//w zmiennej, bo uzywam jej 2 razy: w express i w socket.io
const PgSessionStore = connectPgSimple(session);

const sessionMiddleware = session({
  store: new PgSessionStore({
    pool: pool,
    tableName: "session",
    createTableIfMissing: true, //tabela sama sie zrobi przy pierwszym starcie
  }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 24, // 1 dzien
  },
});

app.use(sessionMiddleware);

// ==========================================
// SOCKET.IO (czat + powiadomienia na zywo)
// ==========================================
const io = new Server(server, {
  cors: {
    origin: frontendUrl,
    credentials: true,
  },
});

//TA SAMA sesja co w express -> w sockecie mam socket.request.session.loggedUserId
io.engine.use(sessionMiddleware);
setupChat(io);

//SPRAWDZENIE czy backend zyje (np. dla Rendera) - "/" jest teraz dla frontu
app.get("/api/health", (req, res) => {
  res.json({ response: true, message: "BOOKSHARING BACKEND IS LIVE" });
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

//MIASTO zalogowanego usera - PUT /api/users/me/city  body: { "city": "Jarocin" }
//pusty tekst albo null = usuniecie miasta
app.put("/api/users/me/city", requireAuth, async (req, res) => {
  let city = req.body.city;

  if (city === undefined || city === null) {
    city = "";
  }

  if (typeof city !== "string") {
    return res.status(400).json({
      response: false,
      user: null,
      error: "VALIDATION_ERROR",
      errors: ["Miasto musi być tekstem"],
    });
  }

  city = city.trim();

  if (city.length > 100) {
    return res.status(400).json({
      response: false,
      user: null,
      error: "VALIDATION_ERROR",
      errors: ["Nazwa miasta może mieć maksymalnie 100 znaków"],
    });
  }

  //w bazie zamiast "" trzymam NULL
  const result = await updateCity_DB(
    req.session.loggedUserId,
    city === "" ? null : city,
  );

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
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
// BIBLIOTEKA UŻYTKOWNIKA (public)
// ==========================================

//np. /api/users/3/books - user (bez maila) + jego dostepne ksiazki
app.get("/api/users/:id/books", async (req, res) => {
  const userId = Number(req.params.id);

  if (Number.isNaN(userId)) {
    return res.status(400).json({
      response: false,
      user: null,
      books: [],
      error: "VALIDATION_ERROR",
      errors: ["Nieprawidłowe id użytkownika"],
    });
  }

  const result = await getUserLibrary_DB(userId);

  if (result.error === "USER_NOT_FOUND") {
    return res.status(404).json(result);
  }

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

// ==========================================
// PROŚBY O KSIĄŻKĘ (REQUESTS)
// ==========================================
// UWAGA: /incoming i /outgoing nad /:id/status (tak samo jak przy books)

//WYSŁANIE PROŚBY - body: { bookId, message, offeredBookId }
//offeredBookId TYLKO przy wymianie - moja ksiazka, ktora daje w zamian
app.post("/api/requests", requireAuth, async (req, res) => {
  const userId = req.session.loggedUserId;
  const bookId = Number(req.body.bookId);
  let message = req.body.message;
  const errors = [];

  if (Number.isNaN(bookId)) {
    errors.push("Nieprawidłowe id książki");
  }

  //wiadomosc opcjonalna, max 1000 znakow
  if (message === undefined || message === null) {
    message = null;
  } else if (typeof message !== "string") {
    errors.push("Wiadomość musi być tekstem");
  } else if (message.trim().length > 1000) {
    errors.push("Wiadomość może mieć maksymalnie 1000 znaków");
  } else {
    message = message.trim() === "" ? null : message.trim();
  }

  if (errors.length > 0) {
    return res.status(400).json({
      response: false,
      request: null,
      error: "VALIDATION_ERROR",
      errors: errors,
    });
  }

  //ksiazka musi istniec...
  const bookResult = await getBookById_DB(bookId);

  if (bookResult.error === "BOOK_NOT_FOUND") {
    return res.status(404).json(bookResult);
  }
  if (bookResult.error === "DB_ERROR") {
    return res.status(500).json(bookResult);
  }

  const book = bookResult.book;

  //...nie moze byc moja...
  if (book.owner_id === userId) {
    return res.status(400).json({
      response: false,
      request: null,
      error: "OWN_BOOK",
      errors: ["Nie możesz poprosić o własną książkę"],
    });
  }

  //...i musi byc dostepna
  if (book.status !== "available") {
    return res.status(409).json({
      response: false,
      request: null,
      error: "BOOK_NOT_AVAILABLE",
      errors: ["Ta książka jest teraz niedostępna"],
    });
  }

  //LIMIT - max 3 aktywne prosby na osobe (kazda o inna ksiazke - tego pilnuje indeks w bazie)
  const activeResult = await countActiveRequests_DB(userId);

  if (activeResult.error === "DB_ERROR") {
    return res.status(500).json(activeResult);
  }

  if (activeResult.count >= MAX_ACTIVE_REQUESTS) {
    return res.status(409).json({
      response: false,
      request: null,
      error: "REQUEST_LIMIT_REACHED",
      errors: [
        `Możesz mieć maksymalnie ${MAX_ACTIVE_REQUESTS} aktywne prośby. Poczekaj na odpowiedź albo anuluj którąś w „Moich udostępnieniach”.`,
      ],
    });
  }

  //WYMIANA - musze podac swoja dostepna ksiazke w zamian
  let offeredBookId = null;

  if (book.offer_type === "exchange") {
    offeredBookId = Number(req.body.offeredBookId);

    if (Number.isNaN(offeredBookId) || offeredBookId === 0) {
      return res.status(400).json({
        response: false,
        request: null,
        error: "VALIDATION_ERROR",
        errors: ["Przy wymianie wybierz swoją książkę, którą dasz w zamian"],
      });
    }

    const offeredResult = await getBookById_DB(offeredBookId);

    if (
      offeredResult.response !== true ||
      offeredResult.book.owner_id !== userId ||
      offeredResult.book.status !== "available"
    ) {
      return res.status(400).json({
        response: false,
        request: null,
        error: "VALIDATION_ERROR",
        errors: ["Książka na wymianę musi być Twoja i dostępna"],
      });
    }
  }

  const result = await addRequest_DB({
    bookId: bookId,
    requesterId: userId,
    offeredBookId: offeredBookId,
    message: message,
  });

  if (result.error === "REQUEST_ALREADY_EXISTS") {
    return res.status(409).json(result);
  }
  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  //NA ZYWO: wlasciciel dostaje info, ze ma nowa prosbe (licznik w menu sie odswiezy)
  io.to(`user_${book.owner_id}`).emit("requests_changed");

  res.status(201).json(result);
});

//PRZYCHODZĄCE - prosby o moje ksiazki
app.get("/api/requests/incoming", requireAuth, async (req, res) => {
  const result = await getIncomingRequests_DB(req.session.loggedUserId);

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

//LICZNIK - ile prosb o moje ksiazki czeka na odpowiedz (menu boczne)
app.get("/api/requests/incoming/count", requireAuth, async (req, res) => {
  const result = await countIncomingPending_DB(req.session.loggedUserId);

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

//WYSŁANE - moje prosby o cudze ksiazki
app.get("/api/requests/outgoing", requireAuth, async (req, res) => {
  const result = await getOutgoingRequests_DB(req.session.loggedUserId);

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

//ZMIANA STATUSU - body: { status: "accepted" | "rejected" | "cancelled" | "completed" | "returned" }
//kto i na co moze zmienic -> src/requests/requestsRules.js
app.put("/api/requests/:id/status", requireAuth, async (req, res) => {
  const requestId = Number(req.params.id);
  const newStatus = req.body.status;
  const userId = req.session.loggedUserId;

  if (Number.isNaN(requestId)) {
    return res.status(400).json({
      response: false,
      request: null,
      error: "VALIDATION_ERROR",
      errors: ["Nieprawidłowe id prośby"],
    });
  }

  const found = await getRequestById_DB(requestId);

  if (found.error === "REQUEST_NOT_FOUND") {
    return res.status(404).json(found);
  }
  if (found.error === "DB_ERROR") {
    return res.status(500).json(found);
  }

  //czy ten user moze zrobic taka zmiane
  const problem = checkStatusChange(found.request, userId, newStatus);

  if (problem) {
    return res.status(problem.status).json({
      response: false,
      request: null,
      error: problem.error,
      errors: [problem.message],
    });
  }

  const result = await changeRequestStatus_DB(found.request, newStatus);

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  //NA ZYWO: obie strony od razu widza nowy status
  io.to(`user_${found.request.owner_id}`).emit("requests_changed");
  io.to(`user_${found.request.requester_id}`).emit("requests_changed");

  res.status(200).json(result);
});

//HISTORIA CZATU prosby - tylko wlasciciel i proszacy
//nowe wiadomosci przychodza juz przez socket ("new_message")
app.get("/api/requests/:id/messages", requireAuth, async (req, res) => {
  const requestId = Number(req.params.id);

  if (Number.isNaN(requestId)) {
    return res.status(400).json({
      response: false,
      messages: [],
      error: "VALIDATION_ERROR",
      errors: ["Nieprawidłowe id prośby"],
    });
  }

  const found = await getRequestById_DB(requestId);

  if (found.error === "REQUEST_NOT_FOUND") {
    return res.status(404).json(found);
  }
  if (found.error === "DB_ERROR") {
    return res.status(500).json(found);
  }

  if (!isParticipant(found.request, req.session.loggedUserId)) {
    return res.status(403).json({
      response: false,
      messages: [],
      error: "FORBIDDEN",
      errors: ["Nie masz dostępu do tej rozmowy"],
    });
  }

  const result = await getMessages_DB(requestId);

  if (result.error === "DB_ERROR") {
    return res.status(500).json(result);
  }

  res.status(200).json(result);
});

// ==========================================
// RESZTA
// ==========================================

app.use(express.static("public"));

// ==========================================
// FRONT (React) - tylko jak jest zbudowany (na Renderze przez "npm run build")
// ==========================================
//lokalnie tego folderu nie ma i front dalej dziala z vite na 5173
const frontendDist = path.join(process.cwd(), "client", "booksharing", "dist");

if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));

  //React Router: kazdy adres ktory NIE jest API (np. /books/5, /mySharings) -> index.html,
  //a dalej React sam wybiera strone
  app.get(/^\/(?!api|socket\.io).*/, (req, res) => {
    res.sendFile(path.join(frontendDist, "index.html"));
  });

  console.log("[FRONT] serwuje zbudowany front z:", frontendDist);
}

app.locals = {
  title: "BookSharing Backend",
  email: "kontakt@patrykkarolczak.pl",
};

// listen na samym koncu, jak juz wszystkie endpointy sa zarejestrowane
//UWAGA: server.listen, a nie app.listen - inaczej socket.io nie dziala
server.listen(port, () => {
  console.log(`Booksharing App listening on: ${port}`);
});
