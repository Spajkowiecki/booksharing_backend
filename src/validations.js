import { users } from "./users/users.js";

export function isPasswordFieldEmpty(password) {
  if (typeof password === "string") {
    const oryginalPassword = password.trim();
    return oryginalPassword.length === 0 ? true : false;
  }

  return true;
}

export function isFieldEmpty(text) {
  if (typeof text === "string") {
    const trimed = text.trim();
    return trimed.length <= 0 ? true : false;
  }

  return true;
}

export function validateUserData(userData) {
  const data = {
    response: false,
    user: null,
    errors: [],
    error: null,
  };

  /* Sprawdzenie czy pola nie są puste */
  const tempUserName = userData.username;
  const tempPassword = userData.password;

  /* sprawdzenie hasla bez jego zmiany */

  const tempEmail = userData.email;

  const usernameRegex = /^[a-zA-Z0-9_.-]{3,20}$/;
  const emailRegex =
    /^[a-zA-Z0-9][a-zA-Z0-9._%+-]*@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/;
  const passwordRegex =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9]).{8,}$/;

  if (isFieldEmpty(tempUserName)) {
    data.errors.push("[username]: field is empty");
  }

  if (!usernameRegex.test(tempUserName) && !isFieldEmpty(tempUserName)) {
    data.errors.push("[username]: contains unallowed chars");
  }

  if (isFieldEmpty(tempEmail)) {
    data.errors.push("[email]: empty!");
  }

  if (!emailRegex.test(tempEmail) && !isFieldEmpty(tempEmail)) {
    data.errors.push("[email] The mail format is incorrect");
  }

  if (isPasswordFieldEmpty(tempPassword)) {
    data.errors.push("[Password]: empty!");
  }

  if (
    !passwordRegex.test(tempPassword) &&
    !isPasswordFieldEmpty(tempPassword)
  ) {
    data.errors.push("[Password] password not contains the rules!");
  }

  if (data.errors.length === 0) {
    data.response = true;
  } else {
    data.response = false;
    data.error = "VALIDATION_ERROR";
  }

  return data;
}
