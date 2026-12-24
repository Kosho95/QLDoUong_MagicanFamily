export class AppError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export function parsePositiveInt(raw, fieldName) {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, 'INVALID_PARAM', `${fieldName} phải là số nguyên dương.`);
  }
  return num;
}

export function parsePositiveNumber(raw, fieldName) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    throw new AppError(400, 'INVALID_PARAM', `${fieldName} phải lớn hơn 0.`);
  }
  return num;
}

export function parseNonNegativeNumber(raw, fieldName) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(400, 'INVALID_PARAM', `${fieldName} không được âm.`);
  }
  return num;
}

export function extractSqlErrorInfo(err) {
  const num = err?.number ?? err?.originalError?.info?.number ?? err?.precedingErrors?.[0]?.number;
  const message =
    err?.originalError?.info?.message ||
    err?.message ||
    'Lỗi truy vấn SQL Server không xác định.';
  return { number: num, message };
}

export function errorMiddleware(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }

  const sqlInfo = extractSqlErrorInfo(err);

  // Lỗi nghiệp vụ từ Stored Procedure / Trigger (50001, 50002, 50003)
  if (sqlInfo.number === 50001 || sqlInfo.number === 50002 || sqlInfo.number === 50003) {
    return res.status(409).json({
      error: {
        code: `SQL_${sqlInfo.number}`,
        message: sqlInfo.message,
        details: { sqlErrorNumber: sqlInfo.number },
      },
    });
  }

  // Lỗi vi phạm UNIQUE constraint (2627, 2601)
  if (sqlInfo.number === 2627 || sqlInfo.number === 2601) {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_RECORD',
        message: 'Dữ liệu bị trùng lặp với bản ghi đã tồn tại trong hệ thống.',
      },
    });
  }

  // Lỗi CHECK constraint (547)
  if (sqlInfo.number === 547) {
    return res.status(400).json({
      error: {
        code: 'CONSTRAINT_VIOLATION',
        message: 'Dữ liệu không thỏa mãn ràng buộc khóa ngoại hoặc kiểm tra của CSDL.',
      },
    });
  }

  console.error('[API Error]', err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Lỗi máy chủ nội bộ hoặc chưa kết nối được SQL Server.',
    },
  });
}
