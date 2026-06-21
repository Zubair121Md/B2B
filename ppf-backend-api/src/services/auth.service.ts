import bcrypt from "bcrypt";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { UserRole } from "@prisma/client";
import { prisma } from "../prisma/client";
import { AppError } from "../utils/errors";

const ACCESS_EXPIRY = "15m";
const REFRESH_TTL_DAYS = 90;
const REFRESH_TTL_MS = REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function signAccessToken(payload: { sub: string; role: UserRole; email: string }): string {
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET as string, {
    expiresIn: ACCESS_EXPIRY,
    issuer: "ppf-api",
    audience: "ppf-client",
  });
}

export async function registerUser(input: {
  email: string;
  password: string;
  companyName: string;
  phone?: string;
}) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError("Email already registered", 409);
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  return prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      role: UserRole.B2B_BUYER,
      companyName: input.companyName,
      phone: input.phone,
      isActive: false,
    },
    select: { id: true, email: true, role: true, companyName: true, isActive: true },
  });
}

export async function loginUser(input: { email: string; password: string; userAgent?: string; ipAddress?: string }) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, email: true, role: true, companyName: true, isActive: true, passwordHash: true },
  });

  const valid = user ? await bcrypt.compare(input.password, user.passwordHash) : false;
  if (!user || !valid) {
    throw new AppError("Invalid email or password", 401);
  }
  if (!user.isActive) {
    throw new AppError("Account inactive. Pending admin approval.", 403);
  }

  const accessToken = signAccessToken({ sub: user.id, role: user.role, email: user.email });
  const rawRefreshToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawRefreshToken);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
    },
  });

  return {
    accessToken,
    rawRefreshToken,
    user: { id: user.id, email: user.email, role: user.role, companyName: user.companyName },
  };
}

export async function refreshSession(rawToken: string, userAgent?: string, ipAddress?: string) {
  const tokenHash = hashToken(rawToken);
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new AppError("Invalid session", 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: stored.userId },
    select: { id: true, email: true, role: true, companyName: true, isActive: true },
  });
  if (!user || !user.isActive) {
    throw new AppError("Account inactive", 403);
  }

  const newRaw = crypto.randomBytes(32).toString("hex");
  await prisma.$transaction([
    prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } }),
    prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(newRaw),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        userAgent,
        ipAddress,
      },
    }),
  ]);

  return {
    accessToken: signAccessToken({ sub: user.id, role: user.role, email: user.email }),
    rawRefreshToken: newRaw,
    user: { id: user.id, email: user.email, role: user.role, companyName: user.companyName },
  };
}

export async function logoutSession(rawToken: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
