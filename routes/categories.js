const express = require("express");
const router = express.Router();
const Category = require("../models/Category");
const authMiddleware = require("../middleware/auth");

// GET /api/categories
router.get("/", async (req, res) => {
  try {
    const categories = await Category.find().sort({ name: 1 });
    return res.json({ success: true, categories });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/categories
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { name, subcategories, description } = req.body;
    if (!name) return res.status(400).json({ success: false, error: "Name is required" });

    const category = await Category.create({ name: name.trim(), subcategories, description });
    return res.status(201).json({ success: true, category });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

