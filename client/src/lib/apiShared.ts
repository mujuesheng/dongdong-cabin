export class ApiError extends Error {
  status: number;
  isJson: boolean;

  constructor(message: string, status: number, isJson: boolean) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isJson = isJson;
  }
}

export function parsePositiveNoteId(id: string | number): number {
  if (typeof id === 'number') {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new ApiError('无效的笔记编号', 400, false);
    }
    return id;
  }
  if (typeof id === 'string') {
    if (!/^[1-9]\d*$/.test(id)) {
      throw new ApiError('无效的笔记编号', 400, false);
    }
    const parsed = Number(id);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new ApiError('无效的笔记编号', 400, false);
    }
    return parsed;
  }
  throw new ApiError('无效的笔记编号', 400, false);
}
