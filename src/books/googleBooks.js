// ==========================================
// GOOGLE BOOKS API
// ==========================================
// klucz jest w .env (GOOGLE_BOOKS_API_KEY), frontend go nigdy nie widzi

const GOOGLE_BOOKS_URL = "https://www.googleapis.com/books/v1/volumes";

//Google zwraca bardzo duzy obiekt, wyciagamy z niego tylko to co nam potrzebne
function simplifyVolume(volume) {
  const info = volume.volumeInfo || {};

  //autorzy - moze ich byc kilku albo wcale
  let author = "Autor nieznany";
  if (info.authors && info.authors.length > 0) {
    author = info.authors.join(", ");
  }

  //okladka - Google czesto daje link http, zmieniamy na https
  let coverUrl = null;
  if (info.imageLinks && info.imageLinks.thumbnail) {
    coverUrl = info.imageLinks.thumbnail.replace("http://", "https://");
  }

  //ISBN - najpierw szukamy 13-cyfrowego, potem 10-cyfrowego
  let isbn = null;
  if (info.industryIdentifiers) {
    const isbn13 = info.industryIdentifiers.find(
      (item) => item.type === "ISBN_13",
    );
    const isbn10 = info.industryIdentifiers.find(
      (item) => item.type === "ISBN_10",
    );

    if (isbn13) {
      isbn = isbn13.identifier;
    } else if (isbn10) {
      isbn = isbn10.identifier;
    }
  }

  let title = "Bez tytułu";
  if (info.title) {
    title = info.title;
  }

  return {
    googleBooksId: volume.id,
    //przycinamy, zeby zmiescilo sie w kolumnach w bazie
    title: title.slice(0, 200),
    author: author.slice(0, 150),
    coverUrl: coverUrl,
    isbn: isbn,
    publishedDate: info.publishedDate || null,
  };
}

//wyszukiwanie ksiazek (podpowiedzi w formularzu)
export async function searchGoogleBooks(query) {
  try {
    const url =
      `${GOOGLE_BOOKS_URL}?q=${encodeURIComponent(query)}` +
      `&printType=books&maxResults=10` +
      `&key=${process.env.GOOGLE_BOOKS_API_KEY}`;

    const response = await fetch(url);

    if (!response.ok) {
      return {
        response: false,
        books: [],
        error: "GOOGLE_API_ERROR",
        errors: [`Google Books API zwróciło status ${response.status}`],
      };
    }

    const data = await response.json();

    //jak nic nie znalazlo to Google w ogole nie zwraca pola items
    if (!data.items) {
      return { response: true, books: [], error: null, errors: [] };
    }

    const books = data.items.map((item) => simplifyVolume(item));

    return { response: true, books: books, error: null, errors: [] };
  } catch (error) {
    return {
      response: false,
      books: [],
      error: "GOOGLE_API_ERROR",
      errors: [`Problem z połączeniem z Google Books: ${error.message}`],
    };
  }
}

//jedna ksiazka po id z Google - sprawdzamy czy naprawde istnieje
export async function getGoogleBookById(googleBooksId) {
  try {
    const url =
      `${GOOGLE_BOOKS_URL}/${encodeURIComponent(googleBooksId)}` +
      `?key=${process.env.GOOGLE_BOOKS_API_KEY}`;

    const response = await fetch(url);

    if (!response.ok) {
      return {
        response: false,
        book: null,
        error: "GOOGLE_BOOK_NOT_FOUND",
        errors: ["Nie znaleziono tej książki w Google Books"],
      };
    }

    const data = await response.json();

    return {
      response: true,
      book: simplifyVolume(data),
      error: null,
      errors: [],
    };
  } catch (error) {
    return {
      response: false,
      book: null,
      error: "GOOGLE_API_ERROR",
      errors: [`Problem z połączeniem z Google Books: ${error.message}`],
    };
  }
}
