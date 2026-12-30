// src/routes/users.routes.js
import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import User from "../models/User.js";
import { normalizeUserLookupIds } from "../services/user-lookup.js";

const router = Router();

// POST /api/users/lookup  body: { ids: [ "<userId>", ... ] }
export async function lookupUsers(req, res, next) {
  const lookup = normalizeUserLookupIds(req.body?.ids);

  if (lookup.error) {
    return res.status(400).json({ error: lookup.error });
  }

  if (lookup.ids.length === 0) return res.json([]);

  try {
    const users = await User.find(
      { _id: { $in: lookup.ids } },
      "name isOnline"
    ).lean();

    return res.json(users);
  } catch (err) {
    // Express 4 does not automatically forward rejected async handlers.
    return next(err);
  }
}

router.post("/lookup", requireAuth, lookupUsers);

export default router;
