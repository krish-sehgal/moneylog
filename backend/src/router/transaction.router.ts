import { Router } from "express";
import { createTransaction, fetchTransactions, updateTransaction, deleteAllTransactions } from "../controller/transaction.controller.js";

const transactionRouter = Router()

transactionRouter.get('/', fetchTransactions)
transactionRouter.post('/create', createTransaction)
transactionRouter.patch('/:id', updateTransaction)
transactionRouter.delete('/', deleteAllTransactions)

export default transactionRouter
