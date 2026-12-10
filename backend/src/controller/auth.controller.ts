import bcrypt from "bcryptjs"
import type { Request, Response } from "express"
import { ApiError, ApiResponse } from "../lib/api.js"
import { AUTH_COOKIE, authCookieOptions, clearAuthCookieOptions } from "../lib/authCookie.js"
import { signToken } from "../lib/jwt.js"
import { getAuthUser } from "../middleware/requireAuth.js"
import { UserModel } from "../model/user.js"
import { loginSchema, type LoginInput } from "../validation/auth.validation.js"

function isDuplicateKeyError(error: unknown): boolean {
    return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 11000
}

async function findOrCreateUser({ phone, password, confirmAccountCreation }: LoginInput) {
    const existing = await UserModel.findOne({ phone }).select("+password")

    if (existing) {
        if (!(await bcrypt.compare(password, existing.password))) {
            throw new ApiError(401, "Invalid phone number or password")
        }
        return { user: existing, isNewUser: false }
    }

    if (!confirmAccountCreation) return null

    try {
        const created = await UserModel.create({
            phone,
            password: await bcrypt.hash(password, 10),
        })
        return { user: created, isNewUser: true }
    } catch (error) {
        // Two requests raced to sign up the same number: fall back to a normal login
        if (!isDuplicateKeyError(error)) {
            throw error
        }

        const raced = await UserModel.findOne({ phone }).select("+password")
        if (!raced || !(await bcrypt.compare(password, raced.password))) {
            throw new ApiError(401, "Invalid phone number or password")
        }
        return { user: raced, isNewUser: false }
    }
}

export async function login(req: Request, res: Response) {
    const result = loginSchema.safeParse(req.body)
    if (!result.success) {
        throw new ApiError(400, result.error.issues[0]?.message ?? "Invalid request body")
    }

    const authenticated = await findOrCreateUser(result.data)
    if (!authenticated) {
        res.status(409).json({
            success: false,
            code: "ACCOUNT_CREATION_CONFIRMATION_REQUIRED",
            message: "Confirm that you want to create a new account",
        })
        return
    }

    const { user, isNewUser } = authenticated
    const token = signToken({ sub: user._id.toString(), phone: user.phone })

    res.cookie(AUTH_COOKIE, token, authCookieOptions())

    const statusCode = isNewUser ? 201 : 200

    res.status(statusCode).json(new ApiResponse(
        statusCode,
        isNewUser ? "Account created and logged in" : "Logged in",
        {
            user: { id: user._id.toString(), phone: user.phone },
        },
    ))
}

export function logout(_req: Request, res: Response) {
    res.clearCookie(AUTH_COOKIE, clearAuthCookieOptions())
    res.status(200).json(new ApiResponse(200, "Logged out"))
}

export function me(req: Request, res: Response) {
    res.status(200).json(new ApiResponse(200, "Current user", getAuthUser(req)))
}
