const mongoose = require("mongoose");

const ExpenseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        "Rent",
        "Electricity Bill",
        "Staff Salary",
        "Transportation",
        "Repairing Equipment",
        "Packaging",
        "Miscellaneous",
      ],
      required: true,
      default: "Miscellaneous",
    },
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, default: Date.now },
    paymentMethod: { type: String, default: "Cash" },
    notes: { type: String, trim: true },
    recordedBy: { type: String, default: "Admin" },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Expense || mongoose.model("Expense", ExpenseSchema);

