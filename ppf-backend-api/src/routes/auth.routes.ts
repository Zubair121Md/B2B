import { Router } from "express";
import { login, logout, refresh, register } from "../controllers/auth.controller";
import { loginLimiter, refreshLimiter, registerLimiter } from "../middleware/rateLimit";

export const authRouter = Router();

authRouter.post("/register", registerLimiter, register);
authRouter.post("/login", loginLimiter, login);
authRouter.post("/refresh", refreshLimiter, refresh);
authRouter.post("/logout", refreshLimiter, logout);
