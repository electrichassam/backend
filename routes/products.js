const express = require("express");
const router = express.Router();
const Product = require("../models/Product");
const StockMovement = require("../models/StockMovement");
const authMiddleware = require("../middleware/auth");

// GET /api/products
router.get("/", async (req, res) => {
  try {
    const { search, category, brand, stockStatus, limit = 200, page = 1 } = req.query;
    const query = { status: "active" };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { sku: { $regex: search, $options: "i" } },
        { barcode: { $regex: search, $options: "i" } },
        { brand: { $regex: search, $options: "i" } },
      ];
    }
    if (category && category !== "All") query.category = category;
    if (brand && brand !== "All") query.brand = brand;

    if (stockStatus === "out") {
      query.currentStock = { $lte: 0 };
    } else if (stockStatus === "low") {
      query.$expr = { $lte: ["$currentStock", "$minStockAlert"] };
    } else if (stockStatus === "in") {
      query.$expr = { $gt: ["$currentStock", "$minStockAlert"] };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [products, total] = await Promise.all([
      Product.find(query).sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      Product.countDocuments(query),
    ]);

    return res.json({ success: true, products, pagination: { total, page: parseInt(page), limit: parseInt(limit) } });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/products/:id
router.get("/:id", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ success: false, error: "Product not found" });
    return res.json({ success: true, product });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/products
router.post("/", authMiddleware, async (req, res) => {
  try {
    const body = req.body;
    if (!body.name || !body.sku || !body.category || body.salePrice === undefined) {
      return res.status(400).json({ success: false, error: "Product Name, SKU, Category, and Sale Price required" });
    }

    const existing = await Product.findOne({ sku: body.sku.toUpperCase().trim() });
    if (existing) {
      return res.status(400).json({ success: false, error: `SKU ${body.sku} already exists` });
    }

    const initialStock = Number(body.currentStock) || 0;
    const product = await Product.create({
      ...body,
      sku: body.sku.toUpperCase().trim(),
      purchasePrice: Number(body.purchasePrice) || 0,
      salePrice: Number(body.salePrice) || 0,
      wholesalePrice: Number(body.wholesalePrice) || Number(body.salePrice) || 0,
      currentStock: initialStock,
      minStockAlert: Number(body.minStockAlert) || 5,
    });

    if (initialStock > 0) {
      await StockMovement.create({
        productId: product._id,
        productName: product.name,
        sku: product.sku,
        type: "ADJUSTMENT_ADD",
        quantity: initialStock,
        previousStock: 0,
        newStock: initialStock,
        referenceNumber: "OPENING_STOCK",
        notes: "Initial inventory setup",
      });
    }

    return res.status(201).json({ success: true, product });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/products/:id
router.put("/:id", authMiddleware, async (req, res) => {
  try {
    const existing = await Product.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, error: "Product not found" });

    const prevStock = existing.currentStock;
    const newStock = req.body.currentStock !== undefined ? Number(req.body.currentStock) : prevStock;

    const updated = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true });

    if (req.body.currentStock !== undefined && newStock !== prevStock) {
      const diff = newStock - prevStock;
      await StockMovement.create({
        productId: updated._id,
        productName: updated.name,
        sku: updated.sku,
        type: diff > 0 ? "ADJUSTMENT_ADD" : "ADJUSTMENT_DAMAGE",
        quantity: Math.abs(diff),
        previousStock: prevStock,
        newStock: newStock,
        referenceNumber: `STOCK-EDIT-${Date.now().toString().slice(-4)}`,
        notes: req.body.stockEditReason || "Stock quantity modified during product update",
      });
    }

    return res.json({ success: true, product: updated });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/products/:id
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    await Product.findByIdAndUpdate(req.params.id, { status: "inactive" });
    return res.json({ success: true, message: "Product deactivated" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

