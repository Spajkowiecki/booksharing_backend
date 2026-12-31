import { pool } from "../database/database.js";

export async function checkIfExistByID_DB(id) {
  try {
    const result = await pool.query(
      `SELECT id, email, username, city FROM users WHERE id = $1`,
      [id],
    );
    if (!result.rows[0]) {
      return {
        response: false,
        user: null,
        error: "USER_NOT_FOUND",
        errors: ["User not exist"],
      };
    }

    return { response: true, user: result.rows[0], error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      user: null,
      error: "DB_ERROR",
      errors: [`postgreSQL connection: ${error.message}`],
    };
  }
}

export async function checkForUser_DB(user) {
  try {
    const request = await pool.query(
      `SELECT * FROM users WHERE email=$1 OR username=$2`,
      [user.email, user.username],
    );

    const response = request.rows[0];
    if (response) {
      return {
        response: false,
        user: null,
        error: "USER_ALREADY_EXISTS",
        errors: "User with this data already exists",
      };
    }

    return {
      response: true,
      user: response,
      error: null,
      errors: null,
    };
  } catch (error) {
    return {
      response: false,
      user: null,
      error: "DB_ERROR",
      errors: `There is problem with DB: ${error.message}`,
    };
  }
}

export async function addUser_DB(user) {
  try {
    const request = await pool.query(
      `INSERT INTO users (username, email, password_hash)
VALUES ($1, $2, $3) RETURNING id, username, email;`,
      [user.username, user.email, user.password],
    );
    // console.log("[1] PostgreSQL rows:", request.rows);
    // console.log("[2] PostgreSQL first row:", request.rows[0]);
    return {
      response: true,
      user: request.rows[0],
    };
  } catch (error) {
    return {
      response: false,
      user: null,
      error: "DB_ERROR",
      errors: `Problem with registering the user ${error.message}`,
    };
  }
}

export async function removeUser_DB(user) {
  try {
    const myUser = await pool.query(
      "SELECT id,username,email FROM users WHERE email=$1 OR username=$2",
      [user.email, user.username],
    );

    if (myUser.rows.length === 0) {
      return {
        response: false,
        user: null,
        error: "USER_NOT_FOUND",
        errors: "User does not exist in DB",
      };
    }

    const request = await pool.query(
      "DELETE FROM users WHERE id = $1 RETURNING id, username, email;",
      [myUser.rows[0].id],
    );

    return {
      response: true,
      user: request.rows[0],
    };
  } catch (error) {
    return {
      response: false,
      user: null,
      error: "DELETE_ERROR",
      errors: `There is problem with deleting user from DB ${error.message}`,
    };
  }
}

//MIASTO usera - widac je przy jego ksiazkach, zeby inni wiedzieli gdzie odebrac
//city = null -> user usunal miasto
export async function updateCity_DB(id, city) {
  try {
    const result = await pool.query(
      `UPDATE users SET city = $1 WHERE id = $2 RETURNING id, email, username, city`,
      [city, id],
    );

    return { response: true, user: result.rows[0], error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      user: null,
      error: "DB_ERROR",
      errors: [`Database query failed: ${error.message}`],
    };
  }
}