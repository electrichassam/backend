const mongoose = require("mongoose");

const ProductSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    barcode: { type: String, trim: true, index: true },
    category: { type: String, required: true, trim: true, index: true },
    subcategory: { type: String, trim: true },
    brand: { type: String, trim: true },
    modelNumber: { type: String, trim: true },
    description: { type: String, trim: true },
    image: { type: String, trim: true },
    purchasePrice: { type: Number, required: true, min: 0, default: 0 },
    salePrice: { type: Number, required: true, min: 0, default: 0 },
    wholesalePrice: { type: Number, min: 0, default: 0 },
    currentStock: { type: Number, required: true, default: 0 },
    minStockAlert: { type: Number, default: 5 },
    unit: {
      type: String,
      enum: ["Piece", "Box", "Meter", "Roll", "Pack", "Dozen", "Kg"],
      default: "Piece",
    },
    unitConversionRatio: { type: Number, default: 1 },
    baseUnit: { type: String, default: "Piece" },
    warrantyDuration: { type: String, default: "No Warranty" },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
  },
  { timestamps: true }
);

ProductSchema.index({ name: "text", sku: "text", barcode: "text", brand: "text" });

module.exports = mongoose.models.Product || mongoose.model("Product", ProductSchema);

