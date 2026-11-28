const express = require("express");
const router = express.Router();
const Expense = require("../models/Expense");
const authMiddleware = require("../middleware/auth");

// GET /api/expenses
router.get("/", async (req, res) => {
  try {
    const { category } = req.query;
    const query = {};
    if (category && category !== "All") query.category = category;
    const expenses = await Expense.find(query).sort({ date: -1 });
    const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
    return res.json({ success: true, expenses, totalAmount });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/expenses
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { title, category, amount, paymentMethod = "Cash", notes } = req.body;
    if (!title || !category || amount === undefined) {
      return res.status(400).json({ success: false, error: "Title, category and amount required" });
    }
    const expense = await Expense.create({
      title,
      category,
      amount: Number(amount),
      paymentMethod,
      notes,
      recordedBy: req.user.name,
    });
    return res.status(201).json({ success: true, expense });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

