-- ==========================================
-- PROŚBY O KSIĄŻKĘ (book_requests)
-- uruchomic RAZ w Query Tool w pgAdmin (baza bookflow)
-- ==========================================

-- statusy:
-- pending   - wyslana, czeka na wlasciciela
-- accepted  - wlasciciel sie zgodzil (ksiazka zarezerwowana, widac maile)
-- rejected  - wlasciciel odrzucil (albo automatycznie, jak zaakceptowal kogos innego)
-- cancelled - proszacy sie wycofal
-- completed - ksiazka przekazana
-- returned  - pozyczona ksiazka wrocila do wlasciciela (tylko lend)

CREATE TABLE book_requests (
  id SERIAL PRIMARY KEY,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- przy wymianie: ksiazka, ktora proszacy daje w zamian
  offered_book_id INTEGER REFERENCES books(id) ON DELETE SET NULL,
  message TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled', 'completed', 'returned')),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- jeden user moze miec tylko JEDNA oczekujaca prosbe o ta sama ksiazke
-- (indeks czesciowy - dziala tylko dla wierszy ze status = 'pending')
CREATE UNIQUE INDEX one_pending_request_per_user
  ON book_requests (book_id, requester_id)
  WHERE status = 'pending';

-- sprawdzenie
SELECT * FROM book_requests;