import { pool } from "../database/database.js";

// kolumny ksiazki w jednym miejscu, zeby nie pisac ich w kazdym SELECT
const bookColumns = `
  books.id, books.owner_id, books.title, books.author, books.description,
  books.review, books.rating,
  books.offer_type, books.price, books.status, books.created_at,
  books.google_books_id, books.cover_url, books.isbn
`;

// ==========================================
// POBIERANIE
// ==========================================

//KATALOG - dostepne ksiazki alfabetycznie + opcjonalnie search (tytul / autor / isbn)
export async function getAvailableBooks_DB(search) {
  try {
    let query = `
      SELECT ${bookColumns}, users.username AS owner_username, users.city AS owner_city
      FROM books
      JOIN users ON users.id = books.owner_id
      WHERE books.status = 'available'
    `;
    let values = [];

    //szukam po tytule, autorze ALBO isbn (w isbn bez myslnikow i spacji)
    if (search) {
      query =
        query +
        ` AND (books.title ILIKE $1 OR books.author ILIKE $1 OR books.isbn ILIKE $2)`;
      values.push(`%${search}%`);
      values.push(`%${search.replace(/[\s-]/g, "")}%`);
    }

    //alfabetycznie po tytule
    query = query + ` ORDER BY books.title ASC`;

    const result = await pool.query(query, values);

    return { response: true, books: result.rows, error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      books: [],
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//MOJE KSIAZKI - najnowsze na gorze
export async function getBooksByOwner_DB(ownerId) {
  try {
    const result = await pool.query(
      `SELECT ${bookColumns}
       FROM books
       WHERE books.owner_id = $1
       ORDER BY books.created_at DESC`,
      [ownerId],
    );

    return { response: true, books: result.rows, error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      books: [],
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//jedna ksiazka po id
export async function getBookById_DB(id) {
  try {
    const result = await pool.query(
      `SELECT ${bookColumns}, users.username AS owner_username, users.city AS owner_city
       FROM books
       JOIN users ON users.id = books.owner_id
       WHERE books.id = $1`,
      [id],
    );

    if (!result.rows[0]) {
      return {
        response: false,
        book: null,
        error: "BOOK_NOT_FOUND",
        errors: ["Nie znaleziono książki"],
      };
    }

    return { response: true, book: result.rows[0], error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      book: null,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//ILE egzemplarzy kazdego ISBN jest dostepnych w BookFlow (+ okladka z naszej bazy)
//potrzebne do plakietki "Dostepna w BookFlow" przy wynikach z google
//zwraca np. counts = { "9788363625214": 2 }, covers = { "9788363625214": "https://..." }
export async function countAvailableByIsbn_DB(isbns) {
  //pusta lista = nie ma o co pytac bazy
  if (isbns.length === 0) {
    return { response: true, counts: {}, covers: {}, error: null, errors: [] };
  }

  try {
    //ANY($1) = "isbn jest na tej liscie", $1 to cala tablica
    //MAX(cover_url) = jakakolwiek okladka z naszej bazy (NULL-e sa pomijane)
    const result = await pool.query(
      `SELECT isbn, COUNT(*)::int AS count, MAX(cover_url) AS cover_url
       FROM books
       WHERE status = 'available' AND isbn = ANY($1)
       GROUP BY isbn`,
      [isbns],
    );

    const counts = {};
    const covers = {};
    for (let i = 0; i < result.rows.length; i++) {
      const row = result.rows[i];
      counts[row.isbn] = row.count;
      if (row.cover_url) {
        covers[row.isbn] = row.cover_url;
      }
    }

    return {
      response: true,
      counts: counts,
      covers: covers,
      error: null,
      errors: [],
    };
  } catch (error) {
    return {
      response: false,
      counts: {},
      covers: {},
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//BIBLIOTEKA USERA - jego dane publiczne (bez maila!) + dostepne ksiazki alfabetycznie
export async function getUserLibrary_DB(userId) {
  try {
    const userResult = await pool.query(
      `SELECT id, username, city FROM users WHERE id = $1`,
      [userId],
    );

    if (!userResult.rows[0]) {
      return {
        response: false,
        user: null,
        books: [],
        error: "USER_NOT_FOUND",
        errors: ["Nie ma takiego użytkownika"],
      };
    }

    const booksResult = await pool.query(
      `SELECT ${bookColumns}, users.username AS owner_username, users.city AS owner_city
       FROM books
       JOIN users ON users.id = books.owner_id
       WHERE books.owner_id = $1 AND books.status = 'available'
       ORDER BY books.title ASC`,
      [userId],
    );

    return {
      response: true,
      user: userResult.rows[0],
      books: booksResult.rows,
      error: null,
      errors: [],
    };
  } catch (error) {
    return {
      response: false,
      user: null,
      books: [],
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

// ==========================================
// DODAWANIE / EDYCJA / USUWANIE
// ==========================================

export async function addBook_DB(book) {
  try {
    const result = await pool.query(
      `INSERT INTO books
         (owner_id, google_books_id, title, author, cover_url, isbn,
          description, review, rating, offer_type, price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING ${bookColumns}`,
      [
        book.ownerId,
        book.googleBooksId,
        book.title,
        book.author,
        book.coverUrl,
        book.isbn,
        book.description,
        book.review,
        book.rating,
        book.offerType,
        book.price,
      ],
    );

    return { response: true, book: result.rows[0], error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      book: null,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//edycja - tylko oferta, opis, recenzja i ocena (title/author/isbn sa z google)
export async function updateBook_DB(id, book) {
  try {
    const result = await pool.query(
      `UPDATE books
       SET description = $1, review = $2, rating = $3, offer_type = $4, price = $5
       WHERE id = $6
       RETURNING ${bookColumns}`,
      [
        book.description,
        book.review,
        book.rating,
        book.offerType,
        book.price,
        id,
      ],
    );

    return { response: true, book: result.rows[0], error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      book: null,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

export async function removeBook_DB(id) {
  try {
    const result = await pool.query(
      `DELETE FROM books WHERE id = $1 RETURNING id, title`,
      [id],
    );

    return { response: true, book: result.rows[0], error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      book: null,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}
