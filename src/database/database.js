import pg from "pg";
import "dotenv/config";
import { Pool } from "pg";

//PRODUKCJA (Render + Neon): jeden adres DATABASE_URL, polaczenie szyfrowane (SSL)
//LOKALNIE: osobne zmienne DB_USER, DB_PASSWORD... z .env (tak jak bylo)
export const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: true,
    })
  : new Pool({
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      database: process.env.DB_NAME,
    });

// console.log("Current directory:", process.cwd());
// console.log("DB_PORT:", process.env.DB_PORT);
// console.log(await pool.query("SELECT NOW()"));

// const email = "test@example.com";
// const password = "test_hash";

// const myUser = {
//   email: "tesst1@example.com",
// };

// const user = await checkForUser_DB(myUser);
// console.log(user);
