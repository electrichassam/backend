const express = require("express");
const router = express.Router();
const Expense = require("../models/Expense");
const authMiddleware = require("../middleware/auth");

// GET /api/expenses
router.get("/", async (req, res) => {
  try {
    const { category, search, startDate, endDate, type } = req.query;
    const query = {};

    if (type && type !== "All") query.type = type;
    if (category && category !== "All") query.category = category;
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { supplierName: { $regex: search, $options: "i" } },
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
    const totalDue = expenses.reduce((sum, e) => sum + (e.dueAmount || 0), 0);
    return res.json({ success: true, expenses, totalAmount, totalDue });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/expenses
router.post("/", authMiddleware, async (req, res) => {
  try {
    const {
      title,
      type = "EXPENSE",
      supplierName = "",
      totalBill,
      paidAmount,
      dueAmount,
      category,
      amount,
      paymentMethod = "Cash",
      notes,
      date,
    } = req.body;

    if (!title || !category || amount === undefined) {
      return res.status(400).json({ success: false, error: "Title, category and amount required" });
    }

    const initialPaid = paidAmount !== undefined ? Number(paidAmount) : Number(amount);
    const expenseDate = date ? new Date(date) : new Date();
    const initialHistory = initialPaid > 0
      ? [{ amount: initialPaid, date: expenseDate, paymentMethod, notes: notes || "Initial payment" }]
      : [];

    const expense = await Expense.create({
      title,
      type,
      supplierName,
      totalBill: totalBill !== undefined ? Number(totalBill) : Number(amount),
      paidAmount: initialPaid,
      dueAmount: dueAmount !== undefined ? Number(dueAmount) : 0,
      category,
      amount: Number(amount),
      paymentMethod,
      notes,
      date: expenseDate,
      recordedBy: req.user?.name || "Admin",
      paymentHistory: initialHistory,
    });
    return res.status(201).json({ success: true, expense });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/expenses/:id/payments (Add Installment / Payment to Supplier Khata)
router.post("/:id/payments", authMiddleware, async (req, res) => {
  try {
    const { amount, date, paymentMethod = "Cash", notes = "" } = req.body;
    const payAmt = Number(amount);
    if (!payAmt || payAmt <= 0) {
      return res.status(400).json({ success: false, error: "Valid payment amount is required" });
    }

    const expense = await Expense.findById(req.params.id);
    if (!expense) return res.status(404).json({ success: false, error: "Record not found" });

    expense.paymentHistory = expense.paymentHistory || [];
    if (expense.paymentHistory.length === 0 && (expense.paidAmount || 0) > 0) {
      expense.paymentHistory.push({
        amount: expense.paidAmount,
        date: expense.date || expense.createdAt || new Date(),
        paymentMethod: expense.paymentMethod || "Cash",
        notes: "Initial payment",
      });
    }
    expense.paymentHistory.push({
      amount: payAmt,
      date: date ? new Date(date) : new Date(),
      paymentMethod,
      notes,
    });

    expense.paidAmount = (expense.paidAmount || 0) + payAmt;
    expense.amount = expense.paidAmount;
    const total = expense.totalBill || expense.paidAmount;
    expense.dueAmount = Math.max(0, total - expense.paidAmount);

    await expense.save();
    return res.json({ success: true, expense });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/expenses/:id (Edit Expense)
router.put("/:id", authMiddleware, async (req, res) => {
  try {
    const { title, type, supplierName, totalBill, paidAmount, dueAmount, category, amount, paymentMethod, notes, date } = req.body;
    const expense = await Expense.findById(req.params.id);
    if (!expense) return res.status(404).json({ success: false, error: "Expense not found" });

    if (title !== undefined) expense.title = title;
    if (type !== undefined) expense.type = type;
    if (supplierName !== undefined) expense.supplierName = supplierName;
    if (totalBill !== undefined) expense.totalBill = Number(totalBill);
    if (paidAmount !== undefined) expense.paidAmount = Number(paidAmount);
    if (dueAmount !== undefined) expense.dueAmount = Number(dueAmount);
    if (category !== undefined) expense.category = category;
    if (amount !== undefined) expense.amount = Number(amount);
    if (paymentMethod !== undefined) expense.paymentMethod = paymentMethod;
    if (notes !== undefined) expense.notes = notes;
    if (date !== undefined) expense.date = new Date(date);

    await expense.save();
    return res.json({ success: true, expense });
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

