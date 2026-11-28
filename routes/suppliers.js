const express = require("express");
const router = express.Router();
const Supplier = require("../models/Supplier");
const SupplierLedger = require("../models/SupplierLedger");
const Purchase = require("../models/Purchase");
const Payment = require("../models/Payment");
const authMiddleware = require("../middleware/auth");

// GET /api/suppliers
router.get("/", async (req, res) => {
  try {
    const { search } = req.query;
    const query = {};
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { companyName: { $regex: search, $options: "i" } },
      ];
    }
    const suppliers = await Supplier.find(query).sort({ updatedAt: -1 });
    return res.json({ success: true, suppliers });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/suppliers/:id
router.get("/:id", async (req, res) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) return res.status(404).json({ success: false, error: "Supplier not found" });

    const [purchases, ledger] = await Promise.all([
      Purchase.find({ supplier: supplier._id }).sort({ createdAt: -1 }),
      SupplierLedger.find({ supplier: supplier._id }).sort({ createdAt: -1 }),
    ]);

    return res.json({ success: true, supplier, purchases, ledger });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/suppliers
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { name, companyName, phone, email, address, openingBalance = 0, notes } = req.body;
    if (!name || !companyName || !phone) {
      return res.status(400).json({ success: false, error: "Name, Company Name, and Phone required" });
    }

    const supplier = await Supplier.create({
      name,
      companyName,
      phone,
      email,
      address,
      openingBalance: Number(openingBalance) || 0,
      remainingBalance: Number(openingBalance) || 0,
      notes,
    });

    if (Number(openingBalance) > 0) {
      await SupplierLedger.create({
        supplier: supplier._id,
        supplierName: supplier.name,
        type: "OPENING_BALANCE",
        debit: 0,
        credit: Number(openingBalance),
        runningBalance: Number(openingBalance),
        description: "Initial opening payable balance",
      });
    }

    return res.status(201).json({ success: true, supplier });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/suppliers/:id/ledger (Pay supplier)
router.post("/:id/ledger", authMiddleware, async (req, res) => {
  try {
    const { amount, paymentMethod = "Bank Transfer", notes } = req.body;
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) return res.status(400).json({ success: false, error: "Invalid payment amount" });

    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) return res.status(404).json({ success: false, error: "Supplier not found" });

    supplier.remainingBalance = supplier.remainingBalance - numAmount;
    supplier.totalPaid = supplier.totalPaid + numAmount;
    await supplier.save();

    await Payment.create({
      amount: numAmount,
      paymentMethod,
      paymentType: "SupplierPayment",
      notes: notes || `Payment to supplier ${supplier.companyName}`,
      receivedBy: req.user.name,
    });

    const ledgerEntry = await SupplierLedger.create({
      supplier: supplier._id,
      supplierName: supplier.name,
      referenceNumber: `PAY-${Date.now().toString().slice(-6)}`,
      type: "PAYMENT",
      debit: numAmount,
      credit: 0,
      runningBalance: supplier.remainingBalance,
      description: notes || `Payment made via ${paymentMethod}`,
    });

    return res.json({ success: true, supplier, ledgerEntry });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

