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

//"J. K. Rowling" -> "Rowling", "Henryk Sienkiewicz" -> "Sienkiewicz"
function getSurname(firstAuthor) {
  if (!firstAuthor) {
    return null;
  }
  const words = firstAuthor.trim().split(" ");
  return words[words.length - 1];
}

//wyciaga link do okladki z danych google, jak nie ma to null
function getCoverFromVolume(volumeInfo) {
  if (volumeInfo.imageLinks && volumeInfo.imageLinks.thumbnail) {
    //google daje http, zmieniam na https zeby przegladarka nie marudzila
    return volumeInfo.imageLinks.thumbnail.replace("http://", "https://");
  }
  if (volumeInfo.imageLinks && volumeInfo.imageLinks.smallThumbnail) {
    //czasem jest tylko mala okladka - lepsza mala niz zadna
    return volumeInfo.imageLinks.smallThumbnail.replace("http://", "https://");
  }
  return null;
}

//z wielkiego obiektu google robie maly, tylko to co mi potrzebne
function simplifyVolume(volume, isbn) {
  const info = volume.volumeInfo;

  let author = "Nieznany autor";
  if (info.authors && info.authors.length > 0) {
    author = info.authors.join(", ");
  }

  //najpierw ISBN-13, jak nie ma to ISBN-10, jak nie ma to ten wpisany
  const foundIsbn =
    getIdentifier(info, "ISBN_13") || getIdentifier(info, "ISBN_10") || isbn;

  return {
    googleBooksId: volume.id,
    title: info.title || "Bez tytułu",
    author: author,
    firstAuthor:
      info.authors && info.authors.length > 0 ? info.authors[0] : null,
    coverUrl: getCoverFromVolume(info),
    isbn: foundIsbn,
    publishedDate: info.publishedDate || null,
    language: info.language || null, //"pl", "en"... - do sortowania (polskie na poczatek)
  };
}

//KROK 2: okladka z Open Library po ISBN (darmowe, BEZ klucza)
//?default=false -> jak okladki nie ma to 404, a nie pusty obrazek 1x1
async function getOpenLibraryCover(isbn) {
  const checkUrl = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;

  try {
    const response = await fetch(checkUrl);

    if (response.ok) {
      //zapisuje link BEZ default=false, bo wiemy juz ze okladka jest
      return `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg`;
    }
    return null;
  } catch (err) {
    console.log("OPEN LIBRARY error:", err.message);
    return null;
  }
}

//KROK 3: okladka INNEGO WYDANIA z google (po tytule i nazwisku)
async function getCoverFromOtherEdition(title, surname) {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;

  //UWAGA: inauthor: lapie tylko JEDNO slowo, wiec samo nazwisko
  let query = title;
  if (surname) {
    query = `${title} inauthor:${surname}`;
  }

  const url = `${GOOGLE_URL}?q=${encodeURIComponent(query)}&maxResults=20&key=${apiKey}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.log("OTHER EDITION status:", response.status);
      return null;
    }

    const googleData = await response.json();
    const items = googleData.items || [];
    console.log(`[OTHER EDITION] szukam: "${query}", wyniki: ${items.length}`);

    for (let i = 0; i < items.length; i++) {
      const info = items[i].volumeInfo;
      const itemTitle = (info.title || "").toLowerCase();

      //tytul musi sie zgadzac, zeby nie wziac okladki np. innej czesci serii
      if (itemTitle.includes(title.toLowerCase())) {
        const cover = getCoverFromVolume(info);
        if (cover) {
          console.log(
            `[OTHER EDITION] okladka z: ${info.title} (${info.publishedDate})`,
          );
          return cover;
        }
      }
    }

    console.log("[OTHER EDITION] zadne wydanie w google nie ma okladki");
    return null;
  } catch (err) {
    console.log("OTHER EDITION error:", err.message);
    return null;
  }
}

//KROK 4: Open Library - wyszukiwarka po tytule i autorze
//OL laczy wszystkie wydania w jedno "dzielo" i daje jego okladke (cover_i),
//nawet jak jest z innego wydania albo z innego jezyka
async function getOpenLibraryCoverByTitle(title, surname) {
  let url = `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&limit=5&fields=title,cover_i`;
  if (surname) {
    url = url + `&author=${encodeURIComponent(surname)}`;
  }

  try {
    //OL prosi zeby sie przedstawic w User-Agent
    const response = await fetch(url, {
      headers: { "User-Agent": "BookFlow (praca inzynierska)" },
    });
    if (!response.ok) {
      console.log("OL SEARCH status:", response.status);
      return null;
    }

    const olData = await response.json();
    const docs = olData.docs || [];
    console.log(
      `[OL SEARCH] szukam: "${title}" / ${surname}, wyniki: ${docs.length}`,
    );

    for (let i = 0; i < docs.length; i++) {
      if (docs[i].cover_i) {
        console.log(`[OL SEARCH] okladka z: ${docs[i].title}`);
        return `https://covers.openlibrary.org/b/id/${docs[i].cover_i}-M.jpg`;
      }
    }

    console.log("[OL SEARCH] brak okladki");
    return null;
  } catch (err) {
    console.log("OL SEARCH error:", err.message);
    return null;
  }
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

    const book = simplifyVolume(foundVolume, isbn);
    const surname = getSurname(book.firstAuthor);

    //GOOGLE NIE MA OKLADKI -> odpalam wszystkie zapasy NARAZ (Promise.all),
    //a nie po kolei - czekam tyle co najwolniejsze zapytanie, a nie sume wszystkich
    if (book.coverUrl === null) {
      const results = await Promise.all([
        getOpenLibraryCover(book.isbn), //2. OL po ISBN-13 - TO wydanie
        isbn !== book.isbn ? getOpenLibraryCover(isbn) : null, //2b. OL po wpisanym ISBN (np. ISBN-10)
        getCoverFromOtherEdition(book.title, surname), //3. google - inne wydanie
        getOpenLibraryCoverByTitle(book.title, surname), //4. OL - inne wydanie / jezyk
      ]);

      //biore PIERWSZA okladke w kolejnosci waznosci (TO wydanie > inne wydanie)
      for (let i = 0; i < results.length; i++) {
        if (results[i]) {
          book.coverUrl = results[i];
          break;
        }
      }
    }

    //firstAuthor byl potrzebny tylko do szukania, na front go nie wysylam
    delete book.firstAuthor;

    data.response = true;
    data.book = book;
    return data;
  } catch (err) {
    console.log("GOOGLE fetch error:", err.message);
    data.error = "GOOGLE_API_ERROR";
    data.errors.push("Nie udało się połączyć z Google Books");
    return data;
  }
}

//NAJNOWSZE NA GORZE - google daje date jako "2023", "2023-05" albo "2023-05-10"
//porownanie tekstow dziala, bo rok jest zawsze na poczatku; brak daty = na koniec
function sortNewestFirst(books) {
  return [...books].sort((a, b) => {
    const dateA = a.publishedDate || "";
    const dateB = b.publishedDate || "";
    return dateB.localeCompare(dateA);
  });
}

//pobranie jednej strony wynikow z google (20 sztuk) - uzywane 2 razy w searchGoogleBooks
async function fetchGooglePage(query, startIndex, extraParams) {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  const url =
    `${GOOGLE_URL}?q=${encodeURIComponent(query)}` +
    `&startIndex=${startIndex}&maxResults=20&printType=books${extraParams}&key=${apiKey}`;

  const googleResponse = await fetch(url);

  if (!googleResponse.ok) {
    console.log("GOOGLE SEARCH status:", googleResponse.status);
    return null;
  }

  const googleData = await googleResponse.json();
  const items = googleData.items || [];

  const books = [];
  for (let i = 0; i < items.length; i++) {
    const book = simplifyVolume(items[i], null);
    delete book.firstAuthor;
    books.push(book);
  }

  return { books: books, isFull: items.length === 20 };
}

//CAŁY KSIĘGOZBIÓR - lista ksiazek z google do katalogu
//text = co user wpisal, field = all / title / author / isbn
//startIndex = od ktorego wyniku (0, 20, 40...) - do "Zaladuj wiecej"
//KOLEJNOSC: najpierw POLSKIE (najnowsze na gorze), potem ZAGRANICZNE (tez najnowsze na gorze)
//UWAGA: przy liscie NIE szukam zapasowych okladek, bo to bylo by 20 x 4 zapytania na strone
export async function searchGoogleBooks(text, field, startIndex) {
  const data = {
    response: false,
    books: [],
    hasMore: false,
    error: null,
    errors: [],
  };

  //SZUKANIE PO ISBN - uzywam TEJ SAMEJ funkcji co przy dodawaniu ksiazki
  //(dokladne dopasowanie numeru + zapasowe okladki, bo to tylko 1 ksiazka)
  //dziala tez jak ktos wpisze ISBN w "Wszystko"
  const cleanedIsbn = text.replace(/[\s-]/g, "").toUpperCase();
  const looksLikeIsbn = /^(\d{9}[\dX]|\d{13})$/.test(cleanedIsbn);

  if (field === "isbn" || (field === "all" && looksLikeIsbn)) {
    //ISBN mozna dostac tylko raz, wiec "Zaladuj wiecej" nie ma sensu
    if (startIndex > 0) {
      data.response = true;
      return data;
    }

    const isbnResult = await getGoogleBookByIsbn(cleanedIsbn);

    if (isbnResult.error === "GOOGLE_API_ERROR") {
      return isbnResult;
    }

    //nie znaleziono = pusta lista, a nie blad (to normalny wynik wyszukiwania)
    if (isbnResult.response === true) {
      data.books.push(isbnResult.book);
    }
    data.response = true;
    return data;
  }

  try {
    //NIC NIE WPISANE = ksiazki "na czasie": najnowsze polskie powiesci
    //UWAGA: langRestrict=pl w google to tylko SUGESTIA (przy orderBy=newest leca tez angielskie),
    //dlatego szukam po POLSKIM slowie "powieść" i jezyk sprawdzam SAM (book.language)
    if (text === "") {
      const page = await fetchGooglePage(
        "powieść",
        startIndex,
        "&orderBy=newest&langRestrict=pl",
      );

      if (page === null) {
        data.error = "GOOGLE_API_ERROR";
        data.errors.push("Nie udało się połączyć z Google Books");
        return data;
      }

      //zapowiedzi z przyszlych lat (np. "2028") wywalam - tego jeszcze nie ma w ksiegarniach
      const currentYear = String(new Date().getFullYear());
      const polishOnly = page.books.filter(
        (b) =>
          b.language === "pl" &&
          (b.publishedDate || "").slice(0, 4) <= currentYear,
      );
      console.log(
        `[CATALOGUE] start: z google ${page.books.length}, polskich ${polishOnly.length}`,
      );

      data.books = sortNewestFirst(polishOnly);
      data.hasMore = page.isFull;
      data.response = true;
      return data;
    }

    let query = text;
    if (field === "title") {
      query = `intitle:${text}`;
    } else if (field === "author") {
      query = `inauthor:${text}`;
    }

    //2 ZAPYTANIA NARAZ: jedno z sugestia "polskie", drugie bez ograniczen
    //(dzieki temu polskich wynikow jest wiecej, a zagraniczne tez sa)
    const [polishPage, allPage] = await Promise.all([
      fetchGooglePage(query, startIndex, "&langRestrict=pl"),
      fetchGooglePage(query, startIndex, ""),
    ]);

    if (polishPage === null || allPage === null) {
      data.error = "GOOGLE_API_ERROR";
      data.errors.push("Nie udało się połączyć z Google Books");
      return data;
    }

    //lacze obie listy bez duplikatow (ta sama ksiazka moze przyjsc w obu)
    const allBooks = [];
    const seenIds = [];
    const both = [...polishPage.books, ...allPage.books];
    for (let i = 0; i < both.length; i++) {
      if (!seenIds.includes(both[i].googleBooksId)) {
        seenIds.push(both[i].googleBooksId);
        allBooks.push(both[i]);
      }
    }

    //SAM dziele na polskie i zagraniczne (nie ufam langRestrict)
    const polish = allBooks.filter((b) => b.language === "pl");
    const foreign = allBooks.filter((b) => b.language !== "pl");

    //polskie: najpierw te z DOKLADNIE takim tytulem jak wpisany, potem reszta od najnowszych
    const searched = text.trim().toLowerCase();
    const polishSorted = sortNewestFirst(polish);
    const polishExact = polishSorted.filter(
      (b) => b.title.toLowerCase() === searched,
    );
    const polishRest = polishSorted.filter(
      (b) => b.title.toLowerCase() !== searched,
    );

    data.books = [...polishExact, ...polishRest, ...sortNewestFirst(foreign)];

    //jest wiecej, jak ktorakolwiek lista przyszla pelna (20)
    data.hasMore = polishPage.isFull || allPage.isFull;
    data.response = true;
    return data;
  } catch (err) {
    console.log("GOOGLE SEARCH error:", err.message);
    data.error = "GOOGLE_API_ERROR";
    data.errors.push("Nie udało się połączyć z Google Books");
    return data;
  }
}
