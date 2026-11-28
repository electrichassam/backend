const express = require("express");
const router = express.Router();
const Expense = require("../models/Expense");
const authMiddleware = require("../middleware/auth");

// GET /api/expenses
router.get("/", async (req, res) => {
  try {
    const { category, search, startDate, endDate } = req.query;
    const query = {};

    if (category && category !== "All") query.category = category;
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { notes: { $regex: search, $options: "i" } },
        { category: { $regex: search, $options: "i" } },
      ];
    }
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) {
        const eDate = new Date(endDate);
        eDate.setHours(23, 59, 59, 999);
        query.date.$lte = eDate;
      }
    }

    const expenses = await Expense.find(query).sort({ date: -1 });
    const totalAmount = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
    return res.json({ success: true, expenses, totalAmount });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/expenses
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { title, category, amount, paymentMethod = "Cash", notes, date } = req.body;
    if (!title || !category || amount === undefined) {
      return res.status(400).json({ success: false, error: "Title, category and amount required" });
    }
    const expense = await Expense.create({
      title,
      category,
      amount: Number(amount),
      paymentMethod,
      notes,
      date: date ? new Date(date) : new Date(),
      recordedBy: req.user?.name || "Admin",
    });
    return res.status(201).json({ success: true, expense });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/expenses/:id
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    await Expense.findByIdAndDelete(id);
    return res.json({ success: true, message: "Expense record deleted" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

