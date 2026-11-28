const mongoose = require("mongoose");

const CustomerLedgerSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    customerName: { type: String, required: true },
    invoiceNumber: { type: String },
    type: {
      type: String,
      enum: ["SALE", "PAYMENT", "RETURN", "OPENING_BALANCE"],
      required: true,
    },
    debit: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    runningBalance: { type: Number, required: true },
    description: { type: String, required: true },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.CustomerLedger || mongoose.model("CustomerLedger", CustomerLedgerSchema);

