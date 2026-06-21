import type { Request, Response } from "express";
import { z } from "zod";
import { loginUser, logoutSession, refreshSession, registerUser } from "../services/auth.service";
import { AppError } from "../utils/errors";

const registerSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8).max(200),
  companyName: z.string().min(2).max(200).trim(),
  phone: z.string().regex(/^\+?[0-9]{10,15}$/).optional(),
});

const loginSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(1).max(200),
});

function refreshCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  // Vercel frontends + Render API are cross-site — cookies need SameSite=None in prod.
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? "none" : "lax") as "none" | "lax",
    path: "/auth",
    maxAge: 90 * 24 * 60 * 60 * 1000,
  };
}

export async function register(req: Request, res: Response): Promise<Response> {
  const payload = registerSchema.parse(req.body);
  const user = await registerUser(payload);
  return res.status(201).json(user);
}

export async function login(req: Request, res: Response): Promise<Response> {
  const payload = loginSchema.parse(req.body);
  const result = await loginUser({
    ...payload,
    userAgent: req.headers["user-agent"],
    ipAddress: req.ip,
  });

  res.cookie("refresh_token", result.rawRefreshToken, refreshCookieOptions());
  return res.status(200).json({ accessToken: result.accessToken, user: result.user });
}

export async function refresh(req: Request, res: Response): Promise<Response> {
  const token = req.cookies?.refresh_token as string | undefined;
  if (!token) {
    throw new AppError("Refresh token missing", 401);
  }

  const result = await refreshSession(token, req.headers["user-agent"], req.ip);
  res.cookie("refresh_token", result.rawRefreshToken, refreshCookieOptions());
  return res.status(200).json({ accessToken: result.accessToken, user: result.user });
}

export async function logout(req: Request, res: Response): Promise<Response> {
  const token = req.cookies?.refresh_token as string | undefined;
  if (token) {
    await logoutSession(token);
  }
  res.clearCookie("refresh_token", { ...refreshCookieOptions(), maxAge: undefined });
  return res.status(200).json({ message: "logged out" });
}
