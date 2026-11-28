const mongoose = require("mongoose");

const SaleItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true },
    sku: { type: String, required: true },
    barcode: { type: String },
    unit: { type: String, default: "Piece" },
    quantity: { type: Number, required: true, min: 0.01 },
    baseQuantity: { type: Number, required: true, min: 0.01 },
    unitPrice: { type: Number, required: true, min: 0 },
    purchaseCost: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0 },
    total: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const SplitPaymentSchema = new mongoose.Schema(
  {
    method: { type: String, required: true },
    amount: { type: Number, required: true },
    reference: { type: String },
  },
  { _id: false }
);

const SaleSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer" },
    customerName: { type: String, required: true, default: "Walk-in Customer" },
    customerPhone: { type: String, default: "" },
    customerType: { type: String, default: "Retail" },
    items: [SaleItemSchema],
    subtotal: { type: Number, required: true, default: 0 },
    orderDiscount: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true, default: 0 },
    paidAmount: { type: Number, required: true, default: 0 },
    remainingBalance: { type: Number, required: true, default: 0 },
    paymentMethod: {
      type: String,
      enum: ["Cash", "Bank Transfer", "JazzCash", "Easypaisa", "Split Payment", "Credit"],
      default: "Cash",
    },
    splitPayments: [SplitPaymentSchema],
    status: {
      type: String,
      enum: ["Completed", "Pending Payment", "Partially Paid", "Cancelled", "Refunded"],
      default: "Completed",
      index: true,
    },
    notes: { type: String },
    createdBy: { type: String, default: "Admin" },
    cancelledAt: { type: Date },
    cancelReason: { type: String },
  },
  { timestamps: true }
);

SaleSchema.index({ invoiceNumber: "text", customerName: "text", customerPhone: "text" });

module.exports = mongoose.models.Sale || mongoose.model("Sale", SaleSchema);

