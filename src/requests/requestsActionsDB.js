import { pool } from "../database/database.js";

// ==========================================
// POBIERANIE
// ==========================================

//jedna prosba + dane ksiazki ktore sa potrzebne do sprawdzania uprawnien
export async function getRequestById_DB(id) {
  try {
    const result = await pool.query(
      `SELECT book_requests.*, books.owner_id, books.offer_type, books.title AS book_title
       FROM book_requests
       JOIN books ON books.id = book_requests.book_id
       WHERE book_requests.id = $1`,
      [id],
    );

    if (!result.rows[0]) {
      return {
        response: false,
        request: null,
        error: "REQUEST_NOT_FOUND",
        errors: ["Nie znaleziono prośby"],
      };
    }

    return { response: true, request: result.rows[0], error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      request: null,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//PRZYCHODZĄCE - prosby o MOJE ksiazki
//mail proszacego widac DOPIERO po akceptacji (CASE WHEN ...)
export async function getIncomingRequests_DB(ownerId) {
  try {
    const result = await pool.query(
      `SELECT book_requests.*,
         books.title AS book_title, books.cover_url AS book_cover,
         books.offer_type, books.price,
         requester.username AS requester_username,
         requester.city AS requester_city,
         CASE WHEN book_requests.status IN ('accepted', 'completed', 'returned')
           THEN requester.email ELSE NULL END AS requester_email,
         offered.title AS offered_title, offered.cover_url AS offered_cover
       FROM book_requests
       JOIN books ON books.id = book_requests.book_id
       JOIN users requester ON requester.id = book_requests.requester_id
       LEFT JOIN books offered ON offered.id = book_requests.offered_book_id
       WHERE books.owner_id = $1
       ORDER BY book_requests.created_at DESC`,
      [ownerId],
    );

    return { response: true, requests: result.rows, error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      requests: [],
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//WYSŁANE - moje prosby o cudze ksiazki
//mail wlasciciela tez dopiero po akceptacji
export async function getOutgoingRequests_DB(requesterId) {
  try {
    const result = await pool.query(
      `SELECT book_requests.*,
         books.title AS book_title, books.cover_url AS book_cover,
         books.offer_type, books.price, books.owner_id,
         owner.username AS owner_username,
         owner.city AS owner_city,
         CASE WHEN book_requests.status IN ('accepted', 'completed', 'returned')
           THEN owner.email ELSE NULL END AS owner_email,
         offered.title AS offered_title, offered.cover_url AS offered_cover
       FROM book_requests
       JOIN books ON books.id = book_requests.book_id
       JOIN users owner ON owner.id = books.owner_id
       LEFT JOIN books offered ON offered.id = book_requests.offered_book_id
       WHERE book_requests.requester_id = $1
       ORDER BY book_requests.created_at DESC`,
      [requesterId],
    );

    return { response: true, requests: result.rows, error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      requests: [],
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//ILE NOWYCH prosb czeka na MOJA odpowiedz - licznik w menu przy "Moje udostepnienia"
export async function countIncomingPending_DB(ownerId) {
  try {
    const result = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM book_requests
       JOIN books ON books.id = book_requests.book_id
       WHERE books.owner_id = $1 AND book_requests.status = 'pending'`,
      [ownerId],
    );

    return { response: true, count: result.rows[0].count, error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      count: 0,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//ILE AKTYWNYCH prosb ma user (pending + accepted) - limit 3 na osobe
//rejected / cancelled / completed / returned sie NIE licza
export async function countActiveRequests_DB(requesterId) {
  try {
    const result = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM book_requests
       WHERE requester_id = $1 AND status IN ('pending', 'accepted')`,
      [requesterId],
    );

    return {
      response: true,
      count: result.rows[0].count,
      error: null,
      errors: [],
    };
  } catch (error) {
    return {
      response: false,
      count: 0,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

// ==========================================
// DODAWANIE
// ==========================================

export async function addRequest_DB(request) {
  try {
    const result = await pool.query(
      `INSERT INTO book_requests (book_id, requester_id, offered_book_id, message)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [
        request.bookId,
        request.requesterId,
        request.offeredBookId,
        request.message,
      ],
    );

    return { response: true, request: result.rows[0], error: null, errors: [] };
  } catch (error) {
    //23505 = naruszenie UNIQUE -> juz jest oczekujaca prosba o ta ksiazke
    if (error.code === "23505") {
      return {
        response: false,
        request: null,
        error: "REQUEST_ALREADY_EXISTS",
        errors: [
          "Już wysłałeś prośbę o tę książkę. Poczekaj na odpowiedź właściciela.",
        ],
      };
    }

    return {
      response: false,
      request: null,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

// ==========================================
// ZMIANA STATUSU (TRANSAKCJA)
// ==========================================

//zmiana statusu prosby + statusu ksiazki RAZEM, w jednej transakcji:
//albo wszystko sie zapisze, albo nic (np. nie bedzie prosby "accepted" przy ksiazce dalej "available")
//request = wynik getRequestById_DB (stary status w request.status)
export async function changeRequestStatus_DB(request, newStatus) {
  //do transakcji potrzebne JEDNO polaczenie z puli, a nie pool.query
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const updated = await client.query(
      `UPDATE book_requests SET status = $1, updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [newStatus, request.id],
    );

    if (newStatus === "accepted") {
      //ksiazka zarezerwowana - nikt nowy nie moze juz prosic
      await client.query(
        `UPDATE books SET status = 'unavailable' WHERE id = $1`,
        [request.book_id],
      );

      //inne oczekujace prosby o ta ksiazke -> automatycznie odrzucone
      await client.query(
        `UPDATE book_requests SET status = 'rejected', updated_at = NOW()
         WHERE book_id = $1 AND id <> $2 AND status = 'pending'`,
        [request.book_id, request.id],
      );

      //wymiana: ksiazka w zamian tez zarezerwowana
      if (request.offered_book_id) {
        await client.query(
          `UPDATE books SET status = 'unavailable' WHERE id = $1`,
          [request.offered_book_id],
        );
      }
    }

    //anulowanie PO akceptacji -> ksiazki wracaja do katalogu
    if (newStatus === "cancelled" && request.status === "accepted") {
      await client.query(
        `UPDATE books SET status = 'available' WHERE id = $1`,
        [request.book_id],
      );

      if (request.offered_book_id) {
        await client.query(
          `UPDATE books SET status = 'available' WHERE id = $1`,
          [request.offered_book_id],
        );
      }
    }

    //przekazana: przy wypozyczeniu ksiazka jest "lent", reszta zostaje "unavailable"
    if (newStatus === "completed" && request.offer_type === "lend") {
      await client.query(`UPDATE books SET status = 'lent' WHERE id = $1`, [
        request.book_id,
      ]);
    }

    //zwrot pozyczonej -> znowu dostepna
    if (newStatus === "returned") {
      await client.query(
        `UPDATE books SET status = 'available' WHERE id = $1`,
        [request.book_id],
      );
    }

    await client.query("COMMIT");

    return {
      response: true,
      request: updated.rows[0],
      error: null,
      errors: [],
    };
  } catch (error) {
    //cos poszlo nie tak -> cofam WSZYSTKIE zmiany z tej transakcji
    await client.query("ROLLBACK");

    return {
      response: false,
      request: null,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  } finally {
    //polaczenie MUSI wrocic do puli, inaczej po kilku prosbach baza "zamarznie"
    client.release();
  }
}