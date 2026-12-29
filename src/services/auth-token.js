export function tokenPredatesPasswordChange(payload, user) {
  if (!user?.passwordChangedAt) return false;

  // A token issued before a reset must not become valid through implicit
  // number coercion or non-finite timestamp comparisons.
  const issuedAt = payload?.iat;
  if (!Number.isSafeInteger(issuedAt) || issuedAt <= 0) return true;

  const issuedAtMs = issuedAt * 1000;
  const changedAtMs = user.passwordChangedAt instanceof Date
    ? user.passwordChangedAt.getTime()
    : NaN;

  if (!Number.isSafeInteger(issuedAtMs) || !Number.isFinite(changedAtMs)) return true;

  // JWT iat uses whole seconds while MongoDB dates include milliseconds.
  // Keep the existing one-second tolerance at the reset boundary.
  return issuedAtMs + 1000 < changedAtMs;
}
