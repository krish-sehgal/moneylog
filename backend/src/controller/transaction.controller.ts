import type { Request, Response } from "express";
import { ApiError, ApiResponse } from "../lib/api.js";
import { TransactionModel } from "../model/transaction.js";
import { Types } from "mongoose";
import { getAuthUser } from "../middleware/requireAuth.js";
import { saveTransactionSchema, updateTransactionSchema } from "../validation/transaction.validation.js";

export async function fetchTransactions(req: Request, res: Response) {
    const user = getAuthUser(req)

    const transactions = await TransactionModel.find({ userId: new Types.ObjectId(user.id) })
        .sort({ _id: -1 })
        .select("amount entry notes date createdAt")
        .lean()

    res.status(200).json(new ApiResponse(200, "Transaction fetched", transactions))
}

export async function updateTransaction(req: Request, res: Response) {
    const user = getAuthUser(req)
    const id = req.params.id
    if (typeof id !== 'string' || !Types.ObjectId.isValid(id)) {
        throw new ApiError(400, "Invalid transaction ID")
    }
    const result = updateTransactionSchema.safeParse(req.body)
    if (!result.success) {
        throw new ApiError(400, result.error.issues[0]?.message ?? "Invalid request body")
    }

    const transaction = await TransactionModel.findOneAndUpdate(
        { _id: new Types.ObjectId(id), userId: new Types.ObjectId(user.id) },
        { $set: result.data },
        { new: true, runValidators: true },
    ).select("amount entry notes date createdAt").lean()

    if (!transaction) throw new ApiError(404, "Transaction not found")
    res.status(200).json(new ApiResponse(200, "Transaction updated", transaction))
}

export async function deleteAllTransactions(req: Request, res: Response) {
    const user = getAuthUser(req)
    const result = await TransactionModel.deleteMany({ userId: new Types.ObjectId(user.id) })
    res.status(200).json(new ApiResponse(200, "Transactions deleted", { deletedCount: result.deletedCount }))
}

export async function createTransaction(req: Request, res: Response) {
    const user = getAuthUser(req)

    const result = saveTransactionSchema.safeParse(req.body)
    if (!result.success) {
        throw new ApiError(400, result.error.issues[0]?.message ?? "Invalid request body")
    }

    const { amount, entry, notes } = result.data

    const payload: {
        userId: Types.ObjectId
        amount: number
        entry: typeof entry
        notes?: string
    } = {
        userId: new Types.ObjectId(user.id),
        amount,
        entry,
    }
    if (notes !== undefined) {
        payload.notes = notes
    }

    const transaction = await TransactionModel.create(payload)

    res.status(201).json(new ApiResponse(201, "Transaction saved", {
        id: transaction._id.toString(),
        amount: transaction.amount,
        entry: transaction.entry,
        notes: transaction.notes,
        createdAt: transaction.createdAt,
    }))
}
