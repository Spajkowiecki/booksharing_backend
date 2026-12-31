-- ==========================================
-- CZAT - wiadomosci przy prosbie (request_messages)
-- uruchomic RAZ w Query Tool w pgAdmin (baza bookflow)
-- ==========================================

-- kazda wiadomosc nalezy do JEDNEJ prosby, czyli rozmowa jest zawsze
-- miedzy wlascicielem ksiazki a osoba ktora prosi
CREATE TABLE request_messages (
  id SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES book_requests(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 1000),
  created_at TIMESTAMP DEFAULT NOW()
);

-- historia czatu zawsze po request_id -> indeks zeby bylo szybko
CREATE INDEX request_messages_request_id ON request_messages (request_id);

-- sprawdzenie
SELECT * FROM request_messages;