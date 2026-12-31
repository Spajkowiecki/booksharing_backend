//REGUŁY ZMIANY STATUSU PROŚBY
//kto moze zmienic status z czego na co - wszystko w jednym miejscu,
//zeby w index.js nie bylo kilometrowych if-ow
//
// "owner"     = wlasciciel ksiazki
// "requester" = osoba ktora prosi
// "both"      = kazde z nich
const allowedChanges = {
  pending: {
    accepted: "owner",
    rejected: "owner",
    cancelled: "requester",
  },
  accepted: {
    completed: "owner", //ksiazka przekazana
    cancelled: "both", //jednak nic z tego (np. nie dogadali sie na czacie)
  },
  completed: {
    returned: "owner", //TYLKO przy wypozyczeniu, sprawdzam nizej
  },
};

//zwraca null jak wszystko ok, albo { status, error, message } jak nie wolno
export function checkStatusChange(request, userId, newStatus) {
  const isOwner = request.owner_id === userId;
  const isRequester = request.requester_id === userId;

  //ktos obcy w ogole nie ma tu nic do roboty
  if (!isOwner && !isRequester) {
    return {
      status: 403,
      error: "FORBIDDEN",
      message: "To nie jest Twoja prośba",
    };
  }

  const fromCurrent = allowedChanges[request.status];

  //np. rejected -> cokolwiek, albo literowka w nowym statusie
  if (!fromCurrent || !fromCurrent[newStatus]) {
    return {
      status: 400,
      error: "INVALID_STATUS_CHANGE",
      message: `Nie można zmienić statusu z "${request.status}" na "${newStatus}"`,
    };
  }

  //zwrot ma sens tylko przy wypozyczeniu
  if (newStatus === "returned" && request.offer_type !== "lend") {
    return {
      status: 400,
      error: "INVALID_STATUS_CHANGE",
      message: "Zwrot dotyczy tylko wypożyczonych książek",
    };
  }

  const who = fromCurrent[newStatus];

  if (who === "owner" && !isOwner) {
    return {
      status: 403,
      error: "FORBIDDEN",
      message: "Tylko właściciel książki może to zrobić",
    };
  }

  if (who === "requester" && !isRequester) {
    return {
      status: 403,
      error: "FORBIDDEN",
      message: "Tylko osoba, która wysłała prośbę, może ją anulować",
    };
  }

  return null;
}
