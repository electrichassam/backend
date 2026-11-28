const express = require("express");
const router = express.Router();
const Settings = require("../models/Settings");
const Sale = require("../models/Sale");
const Product = require("../models/Product");
const Category = require("../models/Category");
const Customer = require("../models/Customer");
const CustomerLedger = require("../models/CustomerLedger");
const Supplier = require("../models/Supplier");
const SupplierLedger = require("../models/SupplierLedger");
const Purchase = require("../models/Purchase");
const Expense = require("../models/Expense");
const RepairJob = require("../models/RepairJob");
const Payment = require("../models/Payment");
const Warranty = require("../models/Warranty");
const StockMovement = require("../models/StockMovement");

// GET /api/settings
router.get("/", async (req, res) => {
  try {
    let settings = await Settings.findOne();
    if (!settings) settings = await Settings.create({});
    return res.json({ success: true, settings });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/settings
router.put("/", async (req, res) => {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create(req.body);
    } else {
      settings = await Settings.findByIdAndUpdate(settings._id, req.body, { new: true });
    }
    return res.json({ success: true, settings });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/settings/reset-data
// Mode: "all" (delete all data) or "sales_only" (delete sales & invoices only)
router.post("/reset-data", async (req, res) => {
  try {
    const { mode } = req.body;

    if (mode === "sales_only") {
      await Sale.deleteMany({});
      await Payment.deleteMany({});
      await Warranty.deleteMany({});
      await StockMovement.deleteMany({});
      await CustomerLedger.deleteMany({});
      await Customer.updateMany({}, { $set: { totalPurchases: 0, totalPaid: 0, remainingBalance: 0 } });

      return res.json({
        success: true,
        message: "All sales, orders, invoices and customer ledger dues have been cleared successfully.",
      });
    }

    if (mode === "all") {
      await Sale.deleteMany({});
      await Product.deleteMany({});
      await Category.deleteMany({});
      await Customer.deleteMany({});
      await CustomerLedger.deleteMany({});
      await Supplier.deleteMany({});
      await SupplierLedger.deleteMany({});
      await Purchase.deleteMany({});
      await Expense.deleteMany({});
      await RepairJob.deleteMany({});
      await Payment.deleteMany({});
      await Warranty.deleteMany({});
      await StockMovement.deleteMany({});

      return res.json({
        success: true,
        message: "Complete database has been wiped clean. Store is now in fresh state.",
      });
    }

    return res.status(400).json({ success: false, error: "Invalid reset mode. Use 'all' or 'sales_only'." });
  } catch (error) {
    console.error("Data wipe error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

