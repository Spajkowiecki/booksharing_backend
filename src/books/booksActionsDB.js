import { pool } from "../database/database.js";

// kolumny, ktore zwracamy przy kazdej ksiazce (zeby nie pisac ich 5 razy)
const bookColumns = `
  books.id, books.owner_id, books.title, books.author, books.description,
  books.offer_type, books.price, books.status, books.created_at,
  books.google_books_id, books.cover_url, books.isbn
`;

// ==========================================
// POBIERANIE KSIĄŻEK
// ==========================================

//katalog - wszystkie dostepne ksiazki, opcjonalnie z wyszukiwaniem
export async function getAvailableBooks_DB(search) {
  try {
    let query = `
      SELECT ${bookColumns}, users.username AS owner_username
      FROM books
      JOIN users ON users.id = books.owner_id
      WHERE books.status = 'available'
    `;
    let values = [];

    if (search) {
      query = query + ` AND (books.title ILIKE $1 OR books.author ILIKE $1)`;
      values.push(`%${search}%`);
    }

    query = query + ` ORDER BY books.created_at DESC`;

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

//ksiazki konkretnego uzytkownika (Moje ksiazki)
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
      `SELECT ${bookColumns}, users.username AS owner_username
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

// ==========================================
// DODAWANIE / EDYCJA / USUWANIE
// ==========================================

export async function addBook_DB(book) {
  try {
    const result = await pool.query(
      `INSERT INTO books
         (owner_id, google_books_id, title, author, cover_url, isbn, description, offer_type, price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING ${bookColumns}`,
      [
        book.ownerId,
        book.googleBooksId,
        book.title,
        book.author,
        book.coverUrl,
        book.isbn,
        book.description,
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

//edycja - tytul i autor sa z Google, wiec zmieniamy tylko oferte i opis
export async function updateBook_DB(id, book) {
  try {
    const result = await pool.query(
      `UPDATE books
       SET description = $1, offer_type = $2, price = $3
       WHERE id = $4
       RETURNING ${bookColumns}`,
      [book.description, book.offerType, book.price, id],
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
