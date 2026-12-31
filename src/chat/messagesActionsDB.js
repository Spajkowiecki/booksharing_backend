import { pool } from "../database/database.js";

//HISTORIA CZATU jednej prosby - od najstarszej do najnowszej
export async function getMessages_DB(requestId) {
  try {
    const result = await pool.query(
      `SELECT request_messages.*, users.username AS sender_username
       FROM request_messages
       JOIN users ON users.id = request_messages.sender_id
       WHERE request_messages.request_id = $1
       ORDER BY request_messages.created_at ASC, request_messages.id ASC`,
      [requestId],
    );

    return { response: true, messages: result.rows, error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      messages: [],
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}

//NOWA WIADOMOSC - zapis + od razu nazwa nadawcy (zeby front mogl ja pokazac)
//WITH ... = najpierw INSERT, potem z tego wyniku SELECT z JOIN na users, w jednym zapytaniu
export async function addMessage_DB(requestId, senderId, text) {
  try {
    const result = await pool.query(
      `WITH new_message AS (
         INSERT INTO request_messages (request_id, sender_id, text)
         VALUES ($1, $2, $3)
         RETURNING *
       )
       SELECT new_message.*, users.username AS sender_username
       FROM new_message
       JOIN users ON users.id = new_message.sender_id`,
      [requestId, senderId, text],
    );

    return { response: true, message: result.rows[0], error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      message: null,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}
