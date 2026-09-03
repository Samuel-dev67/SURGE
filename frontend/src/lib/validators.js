export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')
}

export function getPasswordError(password) {
  if (!password || password.length < 8) return 'Password must be at least 8 characters.'
  return null
}

export function getConfirmPasswordError(password, confirmPassword) {
  if (password !== confirmPassword) return "Passwords don't match."
  return null
}
