/**
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {import("express").NextFunction} next
 */
export function requireAuth(req, res, next) {
  const userSessionID = req.session.loggedUserId;

  if (userSessionID === undefined) {
    return res.status(401).json({
      response: false,
      user: null,
      error: "NOT_AUTHENTICATED",
      errors: ["User is not logged in"],
    });
  }

  next();
}
