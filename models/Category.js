const mongoose = require("mongoose");

const CategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    subcategories: [{ type: String, trim: true }],
    description: { type: String, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Category || mongoose.model("Category", CategorySchema);

