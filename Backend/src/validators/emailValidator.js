import { body, validationResult } from "express-validator";

const emailCheck = body("email")
  .isString()
  .withMessage("Email is required.")
  .bail()
  .trim()
  .toLowerCase()
  .isEmail()
  .withMessage("Please provide a valid email address");

export async function emailValidator(req, res, next) {
  await emailCheck.run(req);

  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    // pass validation errors to the global error handler
    const err = new Error("Validation failed");
    err.statusCode = 400;
    err.errors = errors.array();
    return next(err);
  }

  next();
}
