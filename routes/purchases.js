const express = require("express");
const router = express.Router();
const Purchase = require("../models/Purchase");
const Product = require("../models/Product");
const Supplier = require("../models/Supplier");
const SupplierLedger = require("../models/SupplierLedger");
const StockMovement = require("../models/StockMovement");
const Payment = require("../models/Payment");
const authMiddleware = require("../middleware/auth");

// GET /api/purchases
router.get("/", async (req, res) => {
  try {
    const { search, status } = req.query;
    const query = {};
    if (search) {
      query.$or = [
        { purchaseInvoiceNumber: { $regex: search, $options: "i" } },
        { supplierName: { $regex: search, $options: "i" } },
      ];
    }
    if (status && status !== "All") query.status = status;

    const purchases = await Purchase.find(query).sort({ createdAt: -1 });
    return res.json({ success: true, purchases });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/purchases
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { supplierId, items, discount = 0, tax = 0, paidAmount = 0, paymentMethod = "Cash", notes = "" } = req.body;
    if (!supplierId || !items || items.length === 0) {
      return res.status(400).json({ success: false, error: "Supplier and items required" });
    }

    const supplier = await Supplier.findById(supplierId);
    if (!supplier) return res.status(404).json({ success: false, error: "Supplier not found" });

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const countToday = await Purchase.countDocuments({
      createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
    });
    const seq = (countToday + 1).toString().padStart(4, "0");
    const purchaseInvoiceNumber = `HES-PUR-${dateStr}-${seq}`;

    let subtotal = 0;
    const processedItems = [];

    for (const it of items) {
      const product = await Product.findById(it.productId);
      if (!product) continue;

      const qty = Number(it.quantity) || 1;
      const purchasePrice = Number(it.purchasePrice) || product.purchasePrice;
      const lineTotal = qty * purchasePrice;
      subtotal += lineTotal;

      processedItems.push({
        productId: product._id,
        productName: product.name,
        quantity: qty,
        purchasePrice,
        total: lineTotal,
      });

      const updatedProduct = await Product.findByIdAndUpdate(
        product._id,
        { $inc: { currentStock: qty }, purchasePrice },
        { new: true }
      );

      if (updatedProduct) {
        await StockMovement.create({
          productId: updatedProduct._id,
          productName: updatedProduct.name,
          sku: updatedProduct.sku,
          type: "PURCHASE",
          quantity: qty,
          previousStock: updatedProduct.currentStock - qty,
          newStock: updatedProduct.currentStock,
          referenceNumber: purchaseInvoiceNumber,
          notes: `Purchase from ${supplier.companyName}`,
        });
      }
    }

    const numDiscount = Math.max(0, Number(discount) || 0);
    const numTax = Math.max(0, Number(tax) || 0);
    const totalAmount = Math.max(0, subtotal - numDiscount + numTax);
    const numPaid = Math.max(0, Number(paidAmount) || 0);
    const remainingBalance = Math.max(0, totalAmount - numPaid);

    let status = "Received";
    if (remainingBalance === 0) status = "Paid";
    else if (numPaid > 0) status = "Partially Paid";

    const purchase = await Purchase.create({
      purchaseInvoiceNumber,
      supplier: supplier._id,
      supplierName: `${supplier.name} (${supplier.companyName})`,
      items: processedItems,
      subtotal,
      discount: numDiscount,
      tax: numTax,
      totalAmount,
      paidAmount: numPaid,
      remainingBalance,
      paymentMethod,
      status,
      notes,
    });

    supplier.totalPurchases += totalAmount;
    supplier.totalPaid += numPaid;
    supplier.remainingBalance += remainingBalance;
    await supplier.save();

    await SupplierLedger.create({
      supplier: supplier._id,
      supplierName: supplier.name,
      referenceNumber: purchaseInvoiceNumber,
      type: "PURCHASE",
      debit: 0,
      credit: totalAmount,
      runningBalance: supplier.remainingBalance,
      description: `Purchase Invoice #${purchaseInvoiceNumber}`,
    });

    if (numPaid > 0) {
      await SupplierLedger.create({
        supplier: supplier._id,
        supplierName: supplier.name,
        referenceNumber: purchaseInvoiceNumber,
        type: "PAYMENT",
        debit: numPaid,
        credit: 0,
        runningBalance: supplier.remainingBalance,
        description: `Payment for #${purchaseInvoiceNumber} via ${paymentMethod}`,
      });

      await Payment.create({
        amount: numPaid,
        paymentMethod,
        paymentType: "SupplierPayment",
        reference: purchaseInvoiceNumber,
        notes: `Purchase payment to ${supplier.companyName}`,
        receivedBy: req.user.name,
      });
    }

    return res.status(201).json({ success: true, purchase });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/purchases/:id/payments
router.post("/:id/payments", authMiddleware, async (req, res) => {
  try {
    const { amount, paymentMethod = "Bank Transfer" } = req.body;
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) return res.status(400).json({ success: false, error: "Invalid amount" });

    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) return res.status(404).json({ success: false, error: "Purchase not found" });

    purchase.paidAmount += numAmount;
    purchase.remainingBalance = Math.max(0, purchase.totalAmount - purchase.paidAmount);
    purchase.status = purchase.remainingBalance === 0 ? "Paid" : "Partially Paid";
    await purchase.save();

    const supplier = await Supplier.findById(purchase.supplier);
    if (supplier) {
      supplier.totalPaid += numAmount;
      supplier.remainingBalance = Math.max(0, supplier.remainingBalance - numAmount);
      await supplier.save();

      await SupplierLedger.create({
        supplier: supplier._id,
        supplierName: supplier.name,
        referenceNumber: purchase.purchaseInvoiceNumber,
        type: "PAYMENT",
        debit: numAmount,
        credit: 0,
        runningBalance: supplier.remainingBalance,
        description: `Payment for Purchase #${purchase.purchaseInvoiceNumber} via ${paymentMethod}`,
      });
    }

    return res.json({ success: true, purchase });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/purchases/:id/returns
router.post("/:id/returns", authMiddleware, async (req, res) => {
  try {
    const { returnedItems, reason = "Defective goods returned" } = req.body;
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) return res.status(404).json({ success: false, error: "Purchase not found" });

    let returnTotal = 0;
    for (const ret of returnedItems) {
      const returnQty = Number(ret.quantity) || 0;
      if (returnQty > 0) {
        const item = purchase.items.find((i) => i.productId.toString() === ret.productId);
        if (item) {
          returnTotal += returnQty * item.purchasePrice;
          await Product.findByIdAndUpdate(ret.productId, { $inc: { currentStock: -returnQty } });
          await StockMovement.create({
            productId: item.productId,
            productName: item.productName,
            sku: "",
            type: "PURCHASE_RETURN",
            quantity: -returnQty,
            previousStock: 0,
            newStock: 0,
            referenceNumber: purchase.purchaseInvoiceNumber,
            notes: `Purchase Return: ${reason}`,
          });
        }
      }
    }

    const supplier = await Supplier.findById(purchase.supplier);
    if (supplier) {
      supplier.totalPurchases = Math.max(0, supplier.totalPurchases - returnTotal);
      supplier.remainingBalance = Math.max(0, supplier.remainingBalance - returnTotal);
      await supplier.save();

      await SupplierLedger.create({
        supplier: supplier._id,
        supplierName: supplier.name,
        referenceNumber: purchase.purchaseInvoiceNumber,
        type: "RETURN",
        debit: returnTotal,
        credit: 0,
        runningBalance: supplier.remainingBalance,
        description: `Purchase Return: ${reason}`,
      });
    }

    purchase.status = "Returned";
    await purchase.save();

    return res.json({ success: true, purchase });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

