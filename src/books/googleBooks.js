const GOOGLE_URL = "https://www.googleapis.com/books/v1/volumes";

//wyciaga numer ISBN danego typu (ISBN_13 albo ISBN_10) z danych google
function getIdentifier(volumeInfo, type) {
  const identifiers = volumeInfo.industryIdentifiers || [];

  for (let i = 0; i < identifiers.length; i++) {
    if (identifiers[i].type === type) {
      return identifiers[i].identifier;
    }
  }
  return null;
}

//SPRAWDZA czy ksiazka z google NAPRAWDE ma ten ISBN
//bo google przy nieznanym numerze potrafi zwrocic cos "podobnego" (np. ...002 zamiast ...000)
function hasThisIsbn(volume, isbn) {
  const identifiers = volume.volumeInfo.industryIdentifiers || [];

  for (let i = 0; i < identifiers.length; i++) {
    const googleIsbn = identifiers[i].identifier
      .replace(/-/g, "")
      .toUpperCase();
    if (googleIsbn === isbn) {
      return true;
    }
  }
  return false;
}

//z wielkiego obiektu google robie maly, tylko to co mi potrzebne
function simplifyVolume(volume, isbn) {
  const info = volume.volumeInfo;

  let author = "Nieznany autor";
  if (info.authors && info.authors.length > 0) {
    author = info.authors.join(", ");
  }

  let coverUrl = null;
  if (info.imageLinks && info.imageLinks.thumbnail) {
    //google daje http, zmieniam na https zeby przegladarka nie marudzila
    coverUrl = info.imageLinks.thumbnail.replace("http://", "https://");
  }

  //najpierw ISBN-13, jak nie ma to ISBN-10, jak nie ma to ten wpisany
  const foundIsbn =
    getIdentifier(info, "ISBN_13") || getIdentifier(info, "ISBN_10") || isbn;

  return {
    googleBooksId: volume.id,
    title: info.title || "Bez tytułu",
    author: author,
    coverUrl: coverUrl,
    isbn: foundIsbn,
    publishedDate: info.publishedDate || null,
  };
}

//isbn przychodzi juz WYCZYSZCZONY (cleanIsbn w index.js)
export async function getGoogleBookByIsbn(isbn) {
  const data = {
    response: false,
    book: null,
    error: null,
    errors: [],
  };

  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  const url = `${GOOGLE_URL}?q=isbn:${isbn}&key=${apiKey}`;

  try {
    const googleResponse = await fetch(url);

    if (!googleResponse.ok) {
      console.log("GOOGLE status:", googleResponse.status);
      data.error = "GOOGLE_API_ERROR";
      data.errors.push("Nie udało się połączyć z Google Books");
      return data;
    }

    const googleData = await googleResponse.json();
    const items = googleData.items || [];

    //szukam w wynikach TEJ ksiazki ktora ma dokladnie nasz ISBN
    let foundVolume = null;
    for (let i = 0; i < items.length; i++) {
      if (hasThisIsbn(items[i], isbn)) {
        foundVolume = items[i];
        break;
      }
    }

    if (foundVolume === null) {
      data.error = "GOOGLE_BOOK_NOT_FOUND";
      data.errors.push("Nie znaleziono książki o tym numerze ISBN");
      return data;
    }

    data.response = true;
    data.book = simplifyVolume(foundVolume, isbn);
    return data;
  } catch (err) {
    console.log("GOOGLE fetch error:", err.message);
    data.error = "GOOGLE_API_ERROR";
    data.errors.push("Nie udało się połączyć z Google Books");
    return data;
  }
}
