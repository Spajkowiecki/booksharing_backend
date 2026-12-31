import { getRequestById_DB } from "../requests/requestsActionsDB.js";
import { addMessage_DB } from "./messagesActionsDB.js";

//przy jakich statusach prosby mozna jeszcze pisac
//(odrzucona / anulowana / zwrocona = rozmowa zamknieta, historia zostaje do odczytu)
export const CHAT_OPEN_STATUSES = ["pending", "accepted", "completed"];

//czy user bierze udzial w tej prosbie (wlasciciel ksiazki albo proszacy)
export function isParticipant(request, userId) {
  return request.owner_id === userId || request.requester_id === userId;
}

//POKOJE (rooms) w Socket.IO:
// "user_5"     - kazdy zalogowany user siedzi w swoim pokoju (powiadomienia tylko dla niego)
// "request_12" - czat jednej prosby, wchodzi tam tylko wlasciciel i proszacy
export function setupChat(io) {
  io.on("connection", (socket) => {
    //SESJA z express-session (podpieta w index.js przez io.engine.use)
    const userId = socket.request.session.loggedUserId;

    //niezalogowany nie ma czego szukac na czacie
    if (userId === undefined) {
      console.log("[SOCKET] polaczenie bez sesji - rozlaczam");
      socket.disconnect(true);
      return;
    }

    console.log(`[SOCKET] user ${userId} polaczony (${socket.id})`);
    socket.join(`user_${userId}`);

    //WEJSCIE DO CZATU prosby - otwarcie okna czatu na froncie
    //callback = odpowiedz dla frontu (ok albo blad)
    socket.on("join_request", async (requestId, callback) => {
      const found = await getRequestById_DB(Number(requestId));

      if (found.response !== true || !isParticipant(found.request, userId)) {
        return callback({
          ok: false,
          error: "Nie masz dostępu do tej rozmowy",
        });
      }

      socket.join(`request_${found.request.id}`);
      callback({ ok: true });
    });

    //WYJSCIE Z CZATU - zamkniecie okna
    socket.on("leave_request", (requestId) => {
      socket.leave(`request_${Number(requestId)}`);
    });

    //WYSLANIE WIADOMOSCI
    socket.on("send_message", async (data, callback) => {
      const requestId = Number(data.requestId);
      const text = typeof data.text === "string" ? data.text.trim() : "";

      if (text.length === 0) {
        return callback({ ok: false, error: "Wiadomość nie może być pusta" });
      }
      if (text.length > 1000) {
        return callback({
          ok: false,
          error: "Wiadomość może mieć maksymalnie 1000 znaków",
        });
      }

      //uprawnienia sprawdzam ZA KAZDYM RAZEM (status prosby mogl sie zmienic w miedzyczasie)
      const found = await getRequestById_DB(requestId);

      if (found.response !== true || !isParticipant(found.request, userId)) {
        return callback({
          ok: false,
          error: "Nie masz dostępu do tej rozmowy",
        });
      }

      if (!CHAT_OPEN_STATUSES.includes(found.request.status)) {
        return callback({ ok: false, error: "Ta rozmowa jest już zamknięta" });
      }

      const saved = await addMessage_DB(requestId, userId, text);

      if (saved.response !== true) {
        return callback({
          ok: false,
          error: "Nie udało się wysłać wiadomości",
        });
      }

      //wiadomosc do WSZYSTKICH w pokoju tej prosby (tez do nadawcy - wtedy widzi ze doszla)
      io.to(`request_${requestId}`).emit("new_message", saved.message);

      //powiadomienie dla DRUGIEJ osoby (np. kropka "nowa wiadomosc" jak nie ma otwartego czatu)
      const otherUserId =
        found.request.owner_id === userId
          ? found.request.requester_id
          : found.request.owner_id;
      io.to(`user_${otherUserId}`).emit("message_notification", {
        requestId: requestId,
      });

      callback({ ok: true });
    });

    socket.on("disconnect", () => {
      console.log(`[SOCKET] user ${userId} rozlaczony`);
    });
  });
}
