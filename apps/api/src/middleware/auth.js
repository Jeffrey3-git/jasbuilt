import jwt from "jsonwebtoken";
import { prisma } from "../prisma/client.js";

/**
 * For public routes that personalise their response when a viewer is signed in.
 * A missing or invalid token just means an anonymous viewer, never an error.
 */
export const optionalAuth = (req, res, next) => {
  const header = req.headers.authorization;

  if (header?.startsWith("Bearer ")) {
    try {
      req.viewerId = jwt.verify(header.split(" ")[1], process.env.JWT_SECRET).id;
    } catch {
      // Expired or malformed token: carry on as anonymous.
    }
  }

  next();
};

export const protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization;

    if (!header || !header.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Not authorised — no token" });
    }

    const token = header.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, name: true, username: true, email: true, school: true, avatarUrl: true, role: true, suspendedAt: true, createdAt: true },
    });

    if (!req.user) {
      return res.status(401).json({ error: "User no longer exists" });
    }

    if (req.user.suspendedAt) {
      return res.status(403).json({ message: "This account has been suspended." });
    }

    next();
  } catch (err) {
    res.status(401).json({ error: "Invalid or expired token" });
  }
};

/** Use after `protect`. The role is read from the database on every request. */
export const requireAdmin = (req, res, next) => {
  if (req.user?.role !== "ADMIN") {
    return res.status(403).json({ message: "Admins only." });
  }
  next();
};
