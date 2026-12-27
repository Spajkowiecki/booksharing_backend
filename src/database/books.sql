-- ==========================================
-- Do stawiania bazy danych od początku potrzebny będzie te zapytanie w QuerryTool w pg4Admin

-- Jezeli baza danych bedzie istniec pojawi sie oczekiwany błąd:
-- relation "books" already exists - tabela istnieje i wtedy musze tylko pominąć 
-- CREATE TABLE z sql i uruchomić tylko od INSERT ktora tylko wstawi te dane


-- w przypadku tego błędu insert or update on table "books" violates foreign key  constraint: w INSERT - Na dole jest zrobiony specjalny test który wstawia ksiazki do uzytkownika testowego i w nim trzeba zastąpić ID w obiektach ksiazki na nasze ID odczytane przez poleceniem SELECT

-- Może też sie pojawić błąd dot. typu zmiennej ID users.id ma inny typ niż INTEGER

-- po przejsciu wszystkiego sprawdz czy masz książki po przez wyslanie w QuerryToolsach polecenia SELECT * FROM books - powinno pokazac te ksiazki z Testowego zapytania koncowego

-- ==========================================

CREATE TABLE books (
  id SERIAL PRIMARY KEY,

  -- wlasciciel ksiazki, jak uzytkownik usunie konto to jego ksiazki tez znikaja
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  title VARCHAR(200) NOT NULL,
  author VARCHAR(150) NOT NULL,
  description TEXT,

  -- co wlasciciel chce zrobic z ksiazka
  offer_type VARCHAR(20) NOT NULL
    CHECK (offer_type IN ('lend', 'exchange', 'sell', 'free')),

  -- cena tylko przy sprzedazy
  price NUMERIC(8, 2),

  -- aktualny stan ksiazki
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

-- ==========================================
-- DANE TESTOWE (zmien 1 na id swojego uzytkownika)
-- ==========================================

INSERT INTO books (owner_id, title, author, offer_type, price)
VALUES
  (1, 'Lalka', 'Bolesław Prus', 'lend', NULL),
  (1, 'Pan Tadeusz', 'Adam Mickiewicz', 'exchange', NULL),
  (1, 'Quo vadis', 'Henryk Sienkiewicz', 'sell', 15.00),
  (1, 'Chłopi', 'Władysław Reymont', 'free', NULL);

-- sprawdzenie
SELECT * FROM books;