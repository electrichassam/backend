const mongoose = require("mongoose");

const CustomerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true, lowercase: true },
    address: { type: String, trim: true },
    customerType: {
      type: String,
      enum: ["Regular", "Wholesale", "Retail"],
      default: "Regular",
    },
    openingBalance: { type: Number, default: 0 },
    totalPurchases: { type: Number, default: 0 },
    totalPaid: { type: Number, default: 0 },
    remainingBalance: { type: Number, default: 0 },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

CustomerSchema.index({ name: "text", phone: "text" });

module.exports = mongoose.models.Customer || mongoose.model("Customer", CustomerSchema);

