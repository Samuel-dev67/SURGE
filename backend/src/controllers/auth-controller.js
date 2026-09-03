import {
  registerUser,
  loginUser,
  logoutUser,
  sendPasswordResetEmail,
} from '../services/auth/auth-service.js'
import { getOrCreateProfile } from '../services/auth/profile-service.js'
import { isValidEmail, isValidPassword } from '../utils/validators.js'

export async function register(req, res, next) {
  try {
    const { email, password, displayName } = req.body || {}

    if (!isValidEmail(email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' })
    }
    if (!isValidPassword(password)) {
      return res.status(400).json({ message: 'Password must be at least 8 characters.' })
    }

    const { user, session } = await registerUser({ email, password, displayName })

    res.status(201).json({
      user,
      session,
      message: session ? undefined : 'Check your email to confirm your account before logging in.',
    })
  } catch (err) {
    next(err)
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {}

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ message: 'Enter a valid email and password.' })
    }

    const { user, session } = await loginUser({ email, password })
    res.json({ user, session })
  } catch (err) {
    next(err)
  }
}

export async function logout(req, res, next) {
  try {
    const authHeader = req.headers.authorization
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
    await logoutUser(token)
    res.json({ message: 'Logged out.' })
  } catch (err) {
    next(err)
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body || {}

    if (!isValidEmail(email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' })
    }

    const redirectTo = `${process.env.FRONTEND_ORIGIN}/reset-password`
    await sendPasswordResetEmail(email, redirectTo)

    // Same response whether or not the email exists — avoids leaking
    // which addresses are registered.
    res.json({ message: 'If an account exists for that email, a reset link is on its way.' })
  } catch (err) {
    next(err)
  }
}

export async function me(req, res, next) {
  try {
    const profile = await getOrCreateProfile(req.user)
    res.json({ user: req.user, profile })
  } catch (err) {
    next(err)
  }
}
