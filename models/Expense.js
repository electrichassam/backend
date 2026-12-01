const mongoose = require("mongoose");

const ExpenseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["EXPENSE", "SUPPLIER_PURCHASE"],
      default: "EXPENSE",
    },
    supplierName: { type: String, trim: true },
    totalBill: { type: Number, min: 0 },
    paidAmount: { type: Number, min: 0 },
    dueAmount: { type: Number, min: 0, default: 0 },
    category: {
      type: String,
      required: true,
      default: "Miscellaneous",
    },
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, default: Date.now },
    paymentMethod: { type: String, default: "Cash" },
    notes: { type: String, trim: true },
    recordedBy: { type: String, default: "Admin" },
    paymentHistory: [
      {
        amount: { type: Number, required: true, min: 0 },
        date: { type: Date, default: Date.now },
        paymentMethod: { type: String, default: "Cash" },
        notes: { type: String, trim: true },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.models.Expense || mongoose.model("Expense", ExpenseSchema);

