const mongoose = require("mongoose");

const RepairJobSchema = new mongoose.Schema(
  {
    repairJobNumber: { type: String, required: true, unique: true, index: true },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, required: true, trim: true },
    deviceType: { type: String, required: true, trim: true },
    modelBrand: { type: String, trim: true },
    issueDescription: { type: String, required: true },
    status: {
      type: String,
      enum: ["Pending", "In Progress", "Completed", "Delivered", "Cancelled"],
      default: "Pending",
      index: true,
    },
    estimatedCost: { type: Number, default: 0 },
    finalCost: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    remainingBalance: { type: Number, default: 0 },
    technicianName: { type: String, trim: true },
    partsUsed: [{ type: String }],
    notes: { type: String },
    receivedDate: { type: Date, default: Date.now },
    completedDate: { type: Date },
    deliveredDate: { type: Date },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.RepairJob || mongoose.model("RepairJob", RepairJobSchema);

