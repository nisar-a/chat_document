import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import { env } from "../config/env";
import { HttpError } from "../utils/errors";

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.documind_session;
  if (!token) return next(new HttpError(401, "Authentication required."));
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload !== "object" || typeof payload.sub !== "string" || !Types.ObjectId.isValid(payload.sub)) {
      throw new Error("Invalid session subject.");
    }
    req.userId = new Types.ObjectId(payload.sub);
    next();
  } catch {
    next(new HttpError(401, "Authentication required."));
  }
}

export function requireSameOrigin(req: Request, _res: Response, next: NextFunction) {
  const origin = req.get("origin");
  if (origin && origin !== env.WEB_ORIGIN) return next(new HttpError(403, "Request origin is not allowed."));
  next();
}
