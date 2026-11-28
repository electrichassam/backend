const express = require("express");
const router = express.Router();
const Customer = require("../models/Customer");
const CustomerLedger = require("../models/CustomerLedger");
const Sale = require("../models/Sale");
const Payment = require("../models/Payment");
const RepairJob = require("../models/RepairJob");
const Warranty = require("../models/Warranty");
const authMiddleware = require("../middleware/auth");

// GET /api/customers
router.get("/", async (req, res) => {
  try {
    const { search, type } = req.query;
    const query = {};
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
      ];
    }
    if (type && type !== "All") query.customerType = type;

    const customers = await Customer.find(query).sort({ updatedAt: -1 });
    return res.json({ success: true, customers });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/customers/:id
router.get("/:id", async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) return res.status(404).json({ success: false, error: "Customer not found" });

    const [sales, ledger, repairJobs, warranties] = await Promise.all([
      Sale.find({ customer: customer._id }).sort({ createdAt: -1 }),
      CustomerLedger.find({ customer: customer._id }).sort({ createdAt: -1 }),
      RepairJob.find({ customerPhone: customer.phone }).sort({ createdAt: -1 }),
      Warranty.find({ customerPhone: customer.phone }).sort({ createdAt: -1 }),
    ]);

    return res.json({ success: true, customer, sales, ledger, repairJobs, warranties });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/customers
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { name, phone, email, address, customerType, openingBalance = 0, notes } = req.body;
    if (!name || !phone) return res.status(400).json({ success: false, error: "Name and Phone required" });

    const customer = await Customer.create({
      name,
      phone,
      email,
      address,
      customerType: customerType || "Regular",
      openingBalance: Number(openingBalance) || 0,
      remainingBalance: Number(openingBalance) || 0,
      notes,
    });

    if (Number(openingBalance) > 0) {
      await CustomerLedger.create({
        customer: customer._id,
        customerName: customer.name,
        type: "OPENING_BALANCE",
        debit: Number(openingBalance),
        credit: 0,
        runningBalance: Number(openingBalance),
        description: "Initial opening balance (receivable udhaar)",
      });
    }

    return res.status(201).json({ success: true, customer });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/customers/:id/ledger (Receive payment)
router.post("/:id/ledger", authMiddleware, async (req, res) => {
  try {
    const { amount, paymentMethod = "Cash", notes } = req.body;
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) return res.status(400).json({ success: false, error: "Invalid payment amount" });

    const customer = await Customer.findById(req.params.id);
    if (!customer) return res.status(404).json({ success: false, error: "Customer not found" });

    customer.remainingBalance = customer.remainingBalance - numAmount;
    customer.totalPaid = customer.totalPaid + numAmount;
    await customer.save();

    await Payment.create({
      customerId: customer._id,
      customerName: customer.name,
      amount: numAmount,
      paymentMethod,
      paymentType: "CustomerDuePayment",
      notes: notes || "Customer Udhaar Recovery",
      receivedBy: req.user.name,
    });

    const ledgerEntry = await CustomerLedger.create({
      customer: customer._id,
      customerName: customer.name,
      invoiceNumber: `REC-${Date.now().toString().slice(-6)}`,
      type: "PAYMENT",
      debit: 0,
      credit: numAmount,
      runningBalance: customer.remainingBalance,
      description: notes || `Received payment via ${paymentMethod}`,
    });

    return res.json({ success: true, customer, ledgerEntry });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

