import bcrypt from "bcryptjs";
import { FirebaseScrypt } from "firebase-scrypt";
import { config } from "../config.js";

const ROUNDS = 12;

let scryptVerifier = null;

function getScryptVerifier() {
  if (scryptVerifier) return scryptVerifier;
  const { signerKey, saltSeparator, rounds, memCost } = config.firebaseScrypt;
  if (!signerKey) return null;
  scryptVerifier = new FirebaseScrypt({
    signerKey,
    saltSeparator,
    rounds,
    memCost,
  });
  return scryptVerifier;
}

export async function hashPassword(password) {
  return bcrypt.hash(password, ROUNDS);
}

export async function verifyPassword(user, password) {
  if (user.passwordHash) {
    return bcrypt.compare(password, user.passwordHash);
  }

  if (user.firebaseHash && user.firebaseSalt) {
    const verifier = getScryptVerifier();
    if (!verifier) {
      throw new Error(
        "This account was migrated from Firebase. Set FIREBASE_SCRYPT_* env vars, or reset your password by signing up again with Google."
      );
    }
    const ok = await verifier.verify(
      password,
      user.firebaseSalt,
      user.firebaseHash
    );
    if (ok) {
      // Lazy upgrade to bcrypt
      user.passwordHash = await hashPassword(password);
      user.firebaseHash = undefined;
      user.firebaseSalt = undefined;
      await user.save();
    }
    return ok;
  }

  return false;
}

export function toPublicUser(user) {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt ?? null,
    role: user.role,
    bio: user.bio ?? "",
    profilePicUrl: user.profilePicUrl ?? "",
    favoriteTeams: user.favoriteTeams ?? [],
    hasPassword: Boolean(user.passwordHash || user.firebaseHash),
  };
}
