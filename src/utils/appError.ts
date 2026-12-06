/** 帶 HTTP 狀態碼的業務錯誤；router 依 statusCode 回應。 */
export class AppError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
    this.name = 'AppError';
  }
}
