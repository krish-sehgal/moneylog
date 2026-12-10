import { Router } from "express";
import authRouter from "./auth.router.js";
import transactionRouter from "./transaction.router.js";
import { ApiResponse } from "../lib/api.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { TransactionModel } from "../model/transaction.js";
import { UserModel } from "../model/user.js";

const v1Router = Router()

v1Router.use('/auth', authRouter)
v1Router.get('/stats', async (_req, res) => {
    const [totalUsers, totalTransactions] = await Promise.all([
        UserModel.countDocuments(),
        TransactionModel.countDocuments(),
    ])

    res.status(200).json(new ApiResponse(200, "Stats loaded", { totalUsers, totalTransactions }))
})
v1Router.use('/transactions', requireAuth, transactionRouter)

export default v1Router
