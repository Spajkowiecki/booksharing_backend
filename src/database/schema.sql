-- ==========================================
-- BOOKFLOW - CAŁA BAZA OD ZERA (np. nowa baza na Neonie)
-- wklejam CALOSC w SQL Editor i uruchamiam RAZ
-- tabela "session" (logowanie) zrobi sie sama przy pierwszym starcie backendu
-- ==========================================

-- UZYTKOWNICY
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  city VARCHAR(100),
  role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- KSIAZKI
CREATE TABLE books (
  id SERIAL PRIMARY KEY,
  -- jak uzytkownik usunie konto to jego ksiazki tez znikaja
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  google_books_id VARCHAR(50),
  title VARCHAR(200) NOT NULL,
  author VARCHAR(150) NOT NULL,
  cover_url TEXT,
  isbn VARCHAR(20),
  description TEXT,
  review TEXT,
  rating SMALLINT CHECK (rating BETWEEN 1 AND 5),
  offer_type VARCHAR(20) NOT NULL
    CHECK (offer_type IN ('lend', 'exchange', 'sell', 'free')),
  price NUMERIC(8, 2),
  status VARCHAR(20) NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'lent', 'unavailable')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  -- jak sprzedaz to cena musi byc, jak nie sprzedaz to ceny ma nie byc
  CHECK (
    (offer_type = 'sell' AND price IS NOT NULL AND price > 0)
    OR
    (offer_type <> 'sell' AND price IS NULL)
  )
);

-- PROSBY O KSIAZKE
CREATE TABLE book_requests (
  id SERIAL PRIMARY KEY,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  offered_book_id INTEGER REFERENCES books(id) ON DELETE SET NULL,
  message TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled', 'completed', 'returned')),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- jedna oczekujaca prosba usera o ta sama ksiazke
CREATE UNIQUE INDEX one_pending_request_per_user
  ON book_requests (book_id, requester_id)
  WHERE status = 'pending';

-- CZAT przy prosbie
CREATE TABLE request_messages (
  id SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES book_requests(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 1000),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX request_messages_request_id ON request_messages (request_id);

-- sprawdzenie - ma pokazac 4 tabele
SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';