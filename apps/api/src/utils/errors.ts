export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "HttpError";
  }
}

export function asyncRoute(fn: (req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) => Promise<unknown>) {
  return (req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) => {
    void fn(req, res, next).catch(next);
  };
}
