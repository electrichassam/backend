const express = require("express");
const router = express.Router();
const Product = require("../models/Product");
const StockMovement = require("../models/StockMovement");
const authMiddleware = require("../middleware/auth");

// GET /api/inventory
router.get("/", async (req, res) => {
  try {
    const { category, filter } = req.query;
    const query = { status: "active" };
    if (category && category !== "All") query.category = category;

    if (filter === "low") {
      query.$expr = {
        $and: [{ $gt: ["$currentStock", 0] }, { $lte: ["$currentStock", "$minStockAlert"] }],
      };
    } else if (filter === "out") {
      query.currentStock = { $lte: 0 };
    }

    const products = await Product.find(query).sort({ currentStock: 1 });
    const allProducts = await Product.find({ status: "active" });

    let totalStockValue = 0;
    let totalRetailValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const p of allProducts) {
      const stock = Math.max(0, p.currentStock);
      totalStockValue += stock * (p.purchasePrice || 0);
      totalRetailValue += stock * (p.salePrice || 0);
      if (p.currentStock <= 0) outOfStockCount++;
      else if (p.currentStock <= p.minStockAlert) lowStockCount++;
    }

    return res.json({
      success: true,
      products,
      summary: {
        totalProducts: allProducts.length,
        totalStockValue,
        totalRetailValue,
        potentialProfit: Math.max(0, totalRetailValue - totalStockValue),
        lowStockCount,
        outOfStockCount,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/inventory/movements
router.get("/movements", async (req, res) => {
  try {
    const { type, search, limit = 100 } = req.query;
    const query = {};
    if (type && type !== "All") query.type = type;
    if (search) {
      query.$or = [
        { productName: { $regex: search, $options: "i" } },
        { sku: { $regex: search, $options: "i" } },
      ];
    }
    const movements = await StockMovement.find(query).sort({ createdAt: -1 }).limit(parseInt(limit));
    return res.json({ success: true, movements });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/inventory/adjustments
router.post("/adjustments", authMiddleware, async (req, res) => {
  try {
    const { productId, type, adjustmentType, quantity, reason } = req.body;
    const finalType = type || adjustmentType || "ADJUSTMENT_DAMAGE";
    const qty = Number(quantity);
    if (!productId || isNaN(qty) || qty === 0) {
      return res.status(400).json({ success: false, error: "Product and non-zero quantity required" });
    }

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, error: "Product not found" });

    const previousStock = product.currentStock;
    let delta = 0;
    let newStock = previousStock;

    if (finalType === "ADJUSTMENT_ADD") {
      delta = Math.abs(qty);
      newStock = previousStock + delta;
    } else {
      delta = -Math.abs(qty);
      newStock = Math.max(0, previousStock + delta);
    }

    product.currentStock = newStock;
    await product.save();

    const movement = await StockMovement.create({
      productId: product._id,
      productName: product.name,
      sku: product.sku,
      type: finalType,
      quantity: delta,
      previousStock,
      newStock,
      referenceNumber: `ADJ-${Date.now().toString().slice(-6)}`,
      notes: reason || "Manual stock adjustment",
    });

    return res.json({ success: true, product, movement });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/inventory/movements/:id
router.delete("/movements/:id", authMiddleware, async (req, res) => {
  try {
    const movement = await StockMovement.findByIdAndDelete(req.params.id);
    if (!movement) return res.status(404).json({ success: false, error: "Movement record not found" });
    return res.json({ success: true, message: "Movement record deleted" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/inventory/movements/:id
router.put("/movements/:id", authMiddleware, async (req, res) => {
  try {
    const { notes } = req.body;
    const movement = await StockMovement.findByIdAndUpdate(
      req.params.id,
      { notes },
      { new: true }
    );
    if (!movement) return res.status(404).json({ success: false, error: "Movement not found" });
    return res.json({ success: true, movement });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

