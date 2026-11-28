const mongoose = require("mongoose");

const SupplierLedgerSchema = new mongoose.Schema(
  {
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    supplierName: { type: String, required: true },
    referenceNumber: { type: String },
    type: {
      type: String,
      enum: ["PURCHASE", "PAYMENT", "RETURN", "OPENING_BALANCE"],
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
  mongoose.models.SupplierLedger || mongoose.model("SupplierLedger", SupplierLedgerSchema);

