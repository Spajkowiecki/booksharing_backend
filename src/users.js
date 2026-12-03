import { nanoid } from "nanoid";
import {
  isPasswordFieldEmpty,
  isFieldEmpty,
  validateUserData,
} from "./validations.js";
import argon2d from "argon2";

export const users = [];

export async function addUser(username, email, password) {
  //Domyslny obiekt usera
  const user = {
    id: nanoid(),
    username,
    email,
    password,
  };

  //Validacja usera
  const validatedUser = validateUserData(user);

  if (validatedUser.response) {
    const checkForUser = checkIfUserExist(user);
    if (!checkForUser.response) {
      return {
        response: false,
        user: null,
        error: "DUPLICATE_USER",
        errors: checkForUser.errors,
      };
    }

    //hashowanie hasła
    try {
      const hashedPassword = await argon2d.hash(user.password);

      user.password = hashedPassword;
    } catch (error) {
      console.log(error.stack);
      return {
        response: false,
        user: null,
        error: "HASH_ERROR",
        errors: "There is problem with password hash",
      };
    }

    console.log("dodaje użytkownika do listy!");
    users.push(user);

    const dataForFront = {
      id: user.id,
      username: user.username,
      email: user.email,
    };

    return {
      response: true,
      user: dataForFront,
      error: null,
    };
  }

  return {
    response: false,
    user: null,
    error: "VALIDATION_ERROR",
    errors: validatedUser.error,
  };
}

export async function loginUser(email, password) {
  //sprawdzenie czy taki user jest w bazie
  const myUser = getUserByEmail(email);

  if (myUser === undefined) {
    return {
      response: false,
      user: null,
      error: "INVALID_CREDENTIALS",
      errors: ["Invalid email or password"],
    };
  }

  const dataToFrontEnd = {
    id: myUser.id,
    username: myUser.username,
    email: myUser.email,
  };

  try {
    if (await argon2d.verify(myUser.password, password)) {
      console.log("Password good!");
      return {
        response: true,
        user: dataToFrontEnd,
        error: null,
        errors: [],
      };
    } else {
      console.log("Password bad!");
      return {
        response: false,
        user: null,
        error: "INVALID_CREDENTIALS",
        errors: ["Invalid email or password"],
      };
    }
  } catch (error) {
    console.log(error.stack);
    return {
      response: false,
      error: "LOGIN_ERROR",
      errors: ["Internal server error"],
    };
  }
}

function checkIfUserExist(myUser) {
  const data = {
    response: false,
    errors: [],
  };
  if (users.find((user) => user.username === myUser.username) !== undefined) {
    data.errors.push("[username] User with this name already exist!");
  }

  if (users.find((user) => user.email === myUser.email) !== undefined) {
    data.errors.push("[email] User with this email already exist!");
  }

  if (data.errors.length === 0) {
    data.response = true;
  }

  return data;
}

export function getUserByID(id) {
  const user = users.find((user) => user.id === id);
  if (user === undefined) {
    console.log(`User with this ${id} not exist in DB`);
    return undefined;
  }
  console.log(`I find the user with ID:${id} in DB`);
  return user;
}

export function getUserByUserName(username) {
  const user = users.find((user) => user.username === username);
  if (user === undefined) {
    console.log(`User with this ${username} not exist in DB`);
    return;
  }
  console.log(`I find the user with username:${username} in DB`);

  return user;
}

export function getUserByEmail(email) {
  const user = users.find((user) => user.email === email);

  if (user === undefined) {
    console.log(`User with this ${email} not exist in DB`);
    return;
  }
  console.log(`I find the user with Email: ${email} in DB`);
  return user;
}

export function getUsers() {
  return users;
}

export function updateUser(id, newData) {
  const user = getUserByID(id);
  if (user === undefined) {
    console.log(`Nie znaleziono użytkownika o podanym ID ${id}`);
    console.log(`Nie mogę wprowadzić tych danych: `, newData);

    return;
  }
  console.log(`Znaleziony użytkownik po przez ID: `, user);
  console.log(`Zmieniam dane użytkownika: `, newData);

  /* nadpisuje użytkownika w tablicy obiektów użytkowników */
  /* szukam indexu użytkownika na podstawie jego ID */
  const objectIndex = users.indexOf(user);

  users.splice(objectIndex, 1, { ...user, ...newData });

  return { ...user, ...newData };
}

export function removeUserByID(id) {
  const user = getUserByID(id);
  if (user === undefined) {
    console.log(`Nie znaleziono użytkownika o podanym ID ${id}`);

    return;
  }
  console.log(`Znaleziony użytkownik po przez ID: `, user);

  /* nadpisuje użytkownika w tablicy obiektów użytkowników */
  /* szukam indexu użytkownika na podstawie jego ID */
  const objectIndex = users.indexOf(user);

  users.splice(objectIndex, 1);

  return users;
}
