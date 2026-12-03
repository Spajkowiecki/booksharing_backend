import { users } from "./users.js";

export function isPasswordFieldEmpty(password) {
  const oryginalPassword = password.trim();
  return oryginalPassword.length === 0 ? true : false;
}

export function isFieldEmpty(text) {
  const trimed = text.trim();
  return trimed.length <= 0 ? true : false;
}

export function validateUserData(userData) {
  const data = {
    response: false,
    error: [],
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
    data.error.push("[username]: empty!");
  }

  if (!usernameRegex.test(tempUserName) && !isFieldEmpty(tempUserName)) {
    data.error.push("[username]: contains unallowed chars");
  }

  if (isFieldEmpty(tempEmail)) {
    data.error.push("[email]: empty!");
  }

  if (!emailRegex.test(tempEmail) && !isFieldEmpty(tempEmail)) {
    data.error.push("[email]: incorrect email");
  }

  if (isPasswordFieldEmpty(tempPassword)) {
    data.error.push("[Password]: empty!");
  }

  if (
    !passwordRegex.test(tempPassword) &&
    !isPasswordFieldEmpty(tempPassword)
  ) {
    data.error.push("[Password] password not contains the rules!");
  }

  if (users.find((tempUserName) => userData.username === tempUserName)) {
    data.error.push("[username]: user with this username already exist!");
  }

  if (users.find((tempEmail) => userData.email === tempEmail)) {
    data.error.push("[email]: user with this email already exist!");
  }

  if (data.error.length == 0) {
    data.response = true;
  }

  return data;
}
