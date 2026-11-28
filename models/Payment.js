const mongoose = require("mongoose");

const PaymentSchema = new mongoose.Schema(
  {
    saleId: { type: mongoose.Schema.Types.ObjectId, ref: "Sale" },
    invoiceNumber: { type: String, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "Customer" },
    customerName: { type: String },
    amount: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, required: true },
    paymentType: {
      type: String,
      enum: ["SalePayment", "CustomerDuePayment", "SupplierPayment", "Refund"],
      default: "SalePayment",
    },
    reference: { type: String },
    notes: { type: String },
    receivedBy: { type: String, default: "Admin" },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Payment || mongoose.model("Payment", PaymentSchema);

