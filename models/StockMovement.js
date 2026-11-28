const mongoose = require("mongoose");

const StockMovementSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    productName: { type: String, required: true },
    sku: { type: String, required: true },
    type: {
      type: String,
      enum: [
        "PURCHASE",
        "SALE",
        "SALE_RETURN",
        "PURCHASE_RETURN",
        "ADJUSTMENT_ADD",
        "ADJUSTMENT_DAMAGE",
        "ADJUSTMENT_LOSS",
      ],
      required: true,
      index: true,
    },
    quantity: { type: Number, required: true },
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true },
    referenceNumber: { type: String, required: true },
    notes: { type: String },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.StockMovement || mongoose.model("StockMovement", StockMovementSchema);

