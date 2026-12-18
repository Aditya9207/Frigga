export class AppError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function mapToObject(val) {
  if (val instanceof Map) {
    return Object.fromEntries(val.entries());
  }
  if (val && typeof val === 'object') {
    return { ...val };
  }
  return {};
}
