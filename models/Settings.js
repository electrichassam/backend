const mongoose = require("mongoose");

const SettingsSchema = new mongoose.Schema(
  {
    businessName: {
      type: String,
      default: "Hassam Electric Store & Repairing Centre",
    },
    tagline: {
      type: String,
      default: "Complete Electrical Solutions, Retail & Professional Motor Rewinding Services",
    },
    address: {
      type: String,
      default: "Shop # 12, Main Electric Market, Circular Road, Lahore, Pakistan",
    },
    phone: { type: String, default: "+92 300 8765432" },
    secondaryPhone: { type: String, default: "+92 321 1234567" },
    email: { type: String, default: "contact@hassamelectric.com" },
    currency: { type: String, default: "PKR" },
    currencySymbol: { type: String, default: "Rs." },
    invoiceFooter: {
      type: String,
      default:
        "Thank you for shopping with Hassam Electric Store! Electrical warranty requires presenting the original sales invoice. Goods once sold can be exchanged within 3 days in original packaging.",
    },
    defaultPaymentMethods: {
      type: [String],
      default: ["Cash", "JazzCash", "Easypaisa", "Bank Transfer", "Credit"],
    },
    lowStockThreshold: { type: Number, default: 5 },
    invoicePrefix: { type: String, default: "HES-INV" },
    taxRate: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.Settings || mongoose.model("Settings", SettingsSchema);

