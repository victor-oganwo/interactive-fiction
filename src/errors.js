export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function positiveId(value, name = 'id') {
  const text = String(value);
  if (!/^[1-9]\d*$/.test(text) || !Number.isSafeInteger(Number(text))) {
    throw new HttpError(400, `${name} must be a positive integer`);
  }
  return Number(text);
}

export function requiredText(value, name, max = 200) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw new HttpError(400, `${name} must be nonempty text (up to ${max} characters)`);
  }
  return value.trim();
}

export function optionalText(value, name, max = 5000) {
  if (typeof value !== 'string' || value.length > max) {
    throw new HttpError(400, `${name} must be text (up to ${max} characters)`);
  }
  return value.trim();
}

export function optionalBool(value, name) {
  if (typeof value !== 'boolean') throw new HttpError(400, `${name} must be true or false`);
  return value;
}

export function notFound(value, thing) {
  if (!value) throw new HttpError(404, `${thing} not found`);
  return value;
}

export function errorMiddleware(err, req, res, next) {
  // Prisma known request errors, centralized as the assignment requires.
  const prismaStatuses = { P2002: 409, P2025: 404, P2003: 409 };
  const status = err.status ?? prismaStatuses[err.code] ?? 500;
  if (status === 500) console.error(err);
  const response = { error: status === 500 ? 'internal server error' : err.message };
  if (err.details !== undefined) response.details = err.details;
  res.status(status).json(response);
}
