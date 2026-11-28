const mongoose = require("mongoose");

const WarrantyClaimSchema = new mongoose.Schema(
  {
    claimDate: { type: Date, default: Date.now },
    reason: { type: String, required: true },
    resolution: { type: String },
    resolvedAt: { type: Date },
  },
  { _id: false }
);

const WarrantySchema = new mongoose.Schema(
  {
    warrantyNumber: { type: String, required: true, unique: true, index: true },
    saleId: { type: mongoose.Schema.Types.ObjectId, ref: "Sale" },
    invoiceNumber: { type: String, required: true, index: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true },
    serialNumber: { type: String, trim: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String },
    startDate: { type: Date, default: Date.now },
    duration: { type: String, default: "1 Year" },
    expiryDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["Active", "Claimed", "Expired"],
      default: "Active",
    },
    claims: [WarrantyClaimSchema],
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.Warranty || mongoose.model("Warranty", WarrantySchema);

