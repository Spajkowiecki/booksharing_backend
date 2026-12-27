const allowedOfferTypes = ["lend", "exchange", "sell", "free"];

//usuwa spacje i myslniki z ISBN, np. "978-83-7327-189-0" -> "9788373271890"
export function cleanIsbn(isbn) {
  if (typeof isbn !== "string") {
    return "";
  }
  return isbn.replace(/[\s-]/g, "").toUpperCase();
}

//ISBN ma 10 znakow (ostatni moze byc X) albo 13 cyfr
export function isValidIsbn(isbn) {
  const isbn10 = /^\d{9}[\dX]$/;
  const isbn13 = /^\d{13}$/;
  return isbn10.test(isbn) || isbn13.test(isbn);
}

//isNewBook = true przy dodawaniu (ISBN wymagany)
//isNewBook = false przy edycji (ksiazka juz jest w bazie)
export function validateBookData(bookData, isNewBook) {
  const data = {
    response: false,
    book: null,
    error: null,
    errors: [],
  };

  const isbn = bookData.isbn;
  const description = bookData.description;
  const review = bookData.review;
  const rating = bookData.rating;
  const offerType = bookData.offerType;
  const price = bookData.price;

  //przy dodawaniu ISBN jest OBOWIAZKOWY
  if (isNewBook) {
    const cleaned = cleanIsbn(isbn);

    if (cleaned.length === 0) {
      data.errors.push("[isbn]: Podaj numer ISBN książki");
    } else if (!isValidIsbn(cleaned)) {
      data.errors.push("[isbn]: ISBN musi mieć 10 albo 13 znaków");
    }
  }

  //opis stanu egzemplarza - opcjonalny
  if (description !== undefined && description !== null) {
    if (typeof description !== "string") {
      data.errors.push("[description]: Opis musi być tekstem");
    } else if (description.length > 1000) {
      data.errors.push("[description]: Opis może mieć maksymalnie 1000 znaków");
    }
  }

  //recenzja usera - opcjonalna
  if (review !== undefined && review !== null) {
    if (typeof review !== "string") {
      data.errors.push("[review]: Recenzja musi być tekstem");
    } else if (review.length > 3000) {
      data.errors.push("[review]: Recenzja może mieć maksymalnie 3000 znaków");
    }
  }

  //ocena 1-5 - opcjonalna
  if (rating !== undefined && rating !== null) {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      data.errors.push("[rating]: Ocena musi być liczbą od 1 do 5");
    }
  }

  //typ oferty
  if (!allowedOfferTypes.includes(offerType)) {
    data.errors.push("[offerType]: Wybierz poprawny typ oferty");
  }

  //cena TYLKO przy sprzedazy
  if (offerType === "sell") {
    if (typeof price !== "number" || price <= 0) {
      data.errors.push("[price]: Przy sprzedaży podaj cenę większą od 0");
    }
  }

  if (data.errors.length === 0) {
    data.response = true;
  } else {
    data.error = "VALIDATION_ERROR";
  }

  return data;
}
