import { Router } from "express";
import { register, login, me } from "../controllers/auth.js";
import { protect } from "../middleware/auth.js";
import { loginLimiter, signUpLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.post("/register", signUpLimiter, register);
router.post("/login", loginLimiter, login);
router.get("/me", protect, me);

export default router;