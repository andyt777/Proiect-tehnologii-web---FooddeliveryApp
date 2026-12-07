// Stage 10: the connection pool to MariaDB. The values come from backend/.env (loaded by server.js).
// The pool keeps a few connections open and lends them to requests, instead of opening one per request.
import mysql from "mysql2/promise";

export const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "savoro",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "savoro",
  charset: "utf8mb4",
  // DATETIME values are read and written as UTC, so ISO dates ("...Z") round-trip exactly
  timezone: "Z",
  waitForConnections: true,
  connectionLimit: 10,
});
