const allowedOfferTypes = ["lend", "exchange", "sell", "free"];

//isNewBook = true przy dodawaniu (wtedy googleBooksId jest wymagane)
//isNewBook = false przy edycji (tytul i autor sie nie zmieniaja)
export function validateBookData(bookData, isNewBook) {
  const data = {
    response: false,
    book: null,
    error: null,
    errors: [],
  };

  const googleBooksId = bookData.googleBooksId;
  const description = bookData.description;
  const offerType = bookData.offerType;
  const price = bookData.price;

  //przy dodawaniu musi byc wybrana ksiazka z Google
  if (isNewBook) {
    if (
      typeof googleBooksId !== "string" ||
      googleBooksId.trim().length === 0
    ) {
      data.errors.push("[googleBooksId]: Wybierz książkę z listy wyników");
    }
  }

  //opis jest opcjonalny
  if (description !== undefined && description !== null) {
    if (typeof description !== "string") {
      data.errors.push("[description]: Opis musi być tekstem");
    } else if (description.length > 1000) {
      data.errors.push("[description]: Opis może mieć maksymalnie 1000 znaków");
    }
  }

  //typ oferty
  if (!allowedOfferTypes.includes(offerType)) {
    data.errors.push("[offerType]: Wybierz poprawny typ oferty");
  }

  //cena tylko przy sprzedazy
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
