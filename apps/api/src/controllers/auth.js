import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../prisma/client.js";
import { findAccount, isTaken, readSignUp } from "../services/accounts.js";

// Compared against when there is no such account, so both cases take the same time
const NO_ACCOUNT_HASH = bcrypt.hashSync("no such account", 12);

const signToken = (userId) =>
  jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });

// POST /api/auth/register
export const register = async (req, res, next) => {
  try {
    const { data, message } = readSignUp(req.body);
    if (message) return res.status(400).json({ message });

    if (await isTaken(data)) {
      return res.status(409).json({ error: "Email or username already taken" });
    }

    const password = await bcrypt.hash(data.password, 12);

    const user = await prisma.user.create({
      data: { ...data, password },
    });

    const token = signToken(user.id);

    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        school: user.school,
        role: user.role,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (err) {
    if (err.code === "P2002") return res.status(409).json({ error: "Email or username already taken" });
    next(err);
  }
};

// POST /api/auth/login
export const login = async (req, res, next) => {
  try {
    const { emailOrUsername, password } = req.body ?? {};

    // Only plain text: an object here would reach the database as a query
    if (![emailOrUsername, password].every((value) => typeof value === "string" && value)) {
      return res.status(400).json({ error: "All fields are required" });
    }

    const user = await findAccount(emailOrUsername);
    const valid = await bcrypt.compare(password, user?.password ?? NO_ACCOUNT_HASH);
    if (!user || !valid) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    if (user.suspendedAt) {
      return res.status(403).json({ message: "This account has been suspended." });
    }

    const token = signToken(user.id);

    res.status(200).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        school: user.school,
        role: user.role,
        bio: user.bio,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me — lets the site refresh a saved session (role, suspension)
export const me = (req, res) => {
  const { suspendedAt, ...user } = req.user;
  res.json({ user });
};
