import { badRequest } from '../utils/AppError.js';

export function validate({ body, query, params } = {}) {
  return function validateRequest(req, _res, next) {
    const errors = [];

    if (params) {
      const result = params.safeParse(req.params);
      if (!result.success) {
        errors.push(...formatIssues('params', result.error.issues));
      } else {
        req.params = result.data;
      }
    }

    if (query) {
      const result = query.safeParse(req.query);
      if (!result.success) {
        errors.push(...formatIssues('query', result.error.issues));
      } else {
        req.query = result.data;
      }
    }

    if (body) {
      const result = body.safeParse(req.body);
      if (!result.success) {
        errors.push(...formatIssues('body', result.error.issues));
      } else {
        req.body = result.data;
      }
    }

    if (errors.length > 0) {
      return next(badRequest('Validation failed', errors, 'VALIDATION_ERROR'));
    }

    return next();
  };
}

function formatIssues(location, issues) {
  return issues.map((issue) => ({
    location,
    field: issue.path.join('.'),
    message: issue.message
  }));
}
