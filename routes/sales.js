const express = require("express");
const router = express.Router();
const Sale = require("../models/Sale");
const Product = require("../models/Product");
const Customer = require("../models/Customer");
const CustomerLedger = require("../models/CustomerLedger");
const Payment = require("../models/Payment");
const StockMovement = require("../models/StockMovement");
const Warranty = require("../models/Warranty");
const Settings = require("../models/Settings");
const authMiddleware = require("../middleware/auth");

// GET /api/sales
router.get("/", async (req, res) => {
  try {
    const { search, status, paymentMethod, limit = 100, page = 1 } = req.query;
    const query = {};
    if (search) {
      query.$or = [
        { invoiceNumber: { $regex: search, $options: "i" } },
        { customerName: { $regex: search, $options: "i" } },
        { customerPhone: { $regex: search, $options: "i" } },
      ];
    }
    if (status && status !== "All") query.status = status;
    if (paymentMethod && paymentMethod !== "All") query.paymentMethod = paymentMethod;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [sales, total] = await Promise.all([
      Sale.find(query).sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      Sale.countDocuments(query),
    ]);

    return res.json({ success: true, sales, pagination: { total, page: parseInt(page), limit: parseInt(limit) } });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/sales/:id
router.get("/:id", async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, error: "Sale not found" });
    const payments = await Payment.find({ saleId: sale._id });
    const warranties = await Warranty.find({ saleId: sale._id });
    return res.json({ success: true, sale, payments, warranties });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/sales
router.post("/", authMiddleware, async (req, res) => {
  try {
    const {
      customerId,
      customerName,
      customerPhone,
      items,
      orderDiscount = 0,
      tax = 0,
      paidAmount = 0,
      paymentMethod = "Cash",
      splitPayments = [],
      notes = "",
    } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: "Cart is empty" });
    }

    const settings = (await Settings.findOne()) || { invoicePrefix: "HES-INV" };
    const prefix = settings.invoicePrefix || "HES-INV";
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const saleCountToday = await Sale.countDocuments({
      createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
    });
    const seq = (saleCountToday + 1).toString().padStart(4, "0");
    const invoiceNumber = `${prefix}-${dateStr}-${seq}`;

    let subtotal = 0;
    const processedItems = [];

    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(400).json({ success: false, error: `Product not found: ${item.productId}` });
      }

      const qty = Number(item.quantity) || 1;
      const unitRatio = item.unit === product.unit ? (product.unitConversionRatio || 1) : 1;
      const baseQty = qty * unitRatio;

      if (product.currentStock < baseQty) {
        return res.status(400).json({
          success: false,
          error: `Insufficient stock for "${product.name}". Available: ${product.currentStock}`,
        });
      }

      const unitPrice = Number(item.unitPrice) || product.salePrice;
      const itemDiscount = Number(item.discount) || 0;
      const lineTotal = Math.max(0, qty * unitPrice - itemDiscount);
      subtotal += lineTotal;

      processedItems.push({
        productId: product._id,
        productName: product.name,
        sku: product.sku,
        barcode: product.barcode,
        unit: item.unit || product.unit,
        quantity: qty,
        baseQuantity: baseQty,
        unitPrice,
        purchaseCost: product.purchasePrice || 0,
        discount: itemDiscount,
        total: lineTotal,
        warrantyDuration: product.warrantyDuration,
      });
    }

    const numOrderDiscount = Math.max(0, Number(orderDiscount) || 0);
    const numTax = Math.max(0, Number(tax) || 0);
    const grandTotal = Math.max(0, subtotal - numOrderDiscount + numTax);
    const numPaid = Math.max(0, Number(paidAmount) || 0);
    const remainingBalance = Math.max(0, grandTotal - numPaid);

    let status = "Completed";
    if (numPaid === 0 && grandTotal > 0) status = "Pending Payment";
    else if (remainingBalance > 0) status = "Partially Paid";

    // Deduct stock atomically
    for (const item of processedItems) {
      const updatedProduct = await Product.findByIdAndUpdate(
        item.productId,
        { $inc: { currentStock: -item.baseQuantity } },
        { new: true }
      );
      if (updatedProduct) {
        await StockMovement.create({
          productId: updatedProduct._id,
          productName: updatedProduct.name,
          sku: updatedProduct.sku,
          type: "SALE",
          quantity: -item.baseQuantity,
          previousStock: updatedProduct.currentStock + item.baseQuantity,
          newStock: updatedProduct.currentStock,
          referenceNumber: invoiceNumber,
          notes: `POS Sale - ${item.quantity} ${item.unit}`,
        });
      }
    }

    const sale = await Sale.create({
      invoiceNumber,
      customer: customerId || undefined,
      customerName: customerName || "Walk-in Customer",
      customerPhone: customerPhone || "",
      items: processedItems,
      subtotal,
      orderDiscount: numOrderDiscount,
      tax: numTax,
      grandTotal,
      paidAmount: numPaid,
      remainingBalance,
      paymentMethod,
      splitPayments: paymentMethod === "Split Payment" ? splitPayments : [],
      status,
      notes,
      createdBy: req.user.name,
    });

    if (customerId) {
      const customer = await Customer.findById(customerId);
      if (customer) {
        customer.totalPurchases += grandTotal;
        customer.totalPaid += numPaid;
        customer.remainingBalance += remainingBalance;
        await customer.save();

        await CustomerLedger.create({
          customer: customer._id,
          customerName: customer.name,
          invoiceNumber,
          type: "SALE",
          debit: grandTotal,
          credit: 0,
          runningBalance: customer.remainingBalance,
          description: `Sale Invoice #${invoiceNumber}`,
        });

        if (numPaid > 0) {
          await CustomerLedger.create({
            customer: customer._id,
            customerName: customer.name,
            invoiceNumber,
            type: "PAYMENT",
            debit: 0,
            credit: numPaid,
            runningBalance: customer.remainingBalance,
            description: `Payment for #${invoiceNumber} via ${paymentMethod}`,
          });
        }
      }
    }

    if (numPaid > 0) {
      await Payment.create({
        saleId: sale._id,
        invoiceNumber,
        customerId: customerId || undefined,
        customerName: customerName || "Walk-in Customer",
        amount: numPaid,
        paymentMethod,
        paymentType: "SalePayment",
        notes: `Sale payment for #${invoiceNumber}`,
        receivedBy: req.user.name,
      });
    }

    return res.status(201).json({ success: true, sale });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/sales/:id/payments
router.post("/:id/payments", authMiddleware, async (req, res) => {
  try {
    const { amount, paymentMethod = "Cash", reference, notes } = req.body;
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) return res.status(400).json({ success: false, error: "Invalid amount" });

    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, error: "Sale not found" });

    const newPaid = sale.paidAmount + numAmount;
    const newBal = Math.max(0, sale.grandTotal - newPaid);

    sale.paidAmount = newPaid;
    sale.remainingBalance = newBal;
    sale.status = newBal === 0 ? "Completed" : "Partially Paid";
    await sale.save();

    await Payment.create({
      saleId: sale._id,
      invoiceNumber: sale.invoiceNumber,
      customerId: sale.customer,
      customerName: sale.customerName,
      amount: numAmount,
      paymentMethod,
      paymentType: "SalePayment",
      notes: notes || `Additional payment for Invoice #${sale.invoiceNumber}`,
      receivedBy: req.user.name,
    });

    if (sale.customer) {
      const customer = await Customer.findById(sale.customer);
      if (customer) {
        customer.totalPaid += numAmount;
        customer.remainingBalance = Math.max(0, customer.remainingBalance - numAmount);
        await customer.save();

        await CustomerLedger.create({
          customer: customer._id,
          customerName: customer.name,
          invoiceNumber: sale.invoiceNumber,
          type: "PAYMENT",
          debit: 0,
          credit: numAmount,
          runningBalance: customer.remainingBalance,
          description: `Payment for #${sale.invoiceNumber} via ${paymentMethod}`,
        });
      }
    }

    return res.json({ success: true, sale });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/sales/:id/cancel
router.post("/:id/cancel", authMiddleware, async (req, res) => {
  try {
    const { reason = "Order cancelled" } = req.body;
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, error: "Sale not found" });

    if (sale.status === "Cancelled" || sale.status === "Refunded") {
      return res.status(400).json({ success: false, error: `This order is already ${sale.status}.` });
    }

    for (const item of sale.items) {
      const updatedProduct = await Product.findByIdAndUpdate(
        item.productId,
        { $inc: { currentStock: item.baseQuantity } },
        { new: true }
      );
      if (updatedProduct) {
        await StockMovement.create({
          productId: updatedProduct._id,
          productName: updatedProduct.name,
          sku: updatedProduct.sku,
          type: "SALE_RETURN",
          quantity: item.baseQuantity,
          previousStock: updatedProduct.currentStock - item.baseQuantity,
          newStock: updatedProduct.currentStock,
          referenceNumber: sale.invoiceNumber,
          notes: `Sale Cancel Reversal: ${reason}`,
        });
      }
    }

    if (sale.customer) {
      const customer = await Customer.findById(sale.customer);
      if (customer) {
        customer.totalPurchases = Math.max(0, customer.totalPurchases - sale.grandTotal);
        customer.totalPaid = Math.max(0, customer.totalPaid - sale.paidAmount);
        customer.remainingBalance = Math.max(0, customer.remainingBalance - sale.remainingBalance);
        await customer.save();

        await CustomerLedger.create({
          customer: customer._id,
          customerName: customer.name,
          invoiceNumber: sale.invoiceNumber,
          type: "RETURN",
          debit: 0,
          credit: sale.grandTotal,
          runningBalance: customer.remainingBalance,
          description: `Order Cancellation Reversal: ${reason}`,
        });
      }
    }

    sale.status = "Cancelled";
    sale.cancelledAt = new Date();
    sale.cancelReason = reason;
    await sale.save();

    return res.json({ success: true, sale });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/sales/:id/returns
router.post("/:id/returns", authMiddleware, async (req, res) => {
  try {
    const { returnedItems, refundAmount = 0, reason = "Customer return" } = req.body;
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, error: "Sale not found" });

    if (sale.status === "Refunded" || sale.status === "Cancelled") {
      return res.status(400).json({ success: false, error: `This sale is already ${sale.status}.` });
    }

    let returnVal = 0;
    for (const ret of returnedItems) {
      const returnQty = Number(ret.quantity) || 0;
      if (returnQty > 0) {
        const item = sale.items.find((i) => i.productId.toString() === ret.productId);
        if (item) {
          const ratio = item.baseQuantity / item.quantity;
          const baseQty = returnQty * ratio;
          returnVal += returnQty * item.unitPrice;

          await Product.findByIdAndUpdate(ret.productId, { $inc: { currentStock: baseQty } });
          await StockMovement.create({
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            type: "SALE_RETURN",
            quantity: baseQty,
            previousStock: 0,
            newStock: 0,
            referenceNumber: sale.invoiceNumber,
            notes: `Sale Return: ${reason}`,
          });
        }
      }
    }

    if (sale.customer) {
      const customer = await Customer.findById(sale.customer);
      if (customer) {
        customer.totalPurchases = Math.max(0, customer.totalPurchases - returnVal);
        customer.remainingBalance = Math.max(0, customer.remainingBalance - returnVal);
        await customer.save();

        await CustomerLedger.create({
          customer: customer._id,
          customerName: customer.name,
          invoiceNumber: sale.invoiceNumber,
          type: "RETURN",
          debit: 0,
          credit: returnVal,
          runningBalance: customer.remainingBalance,
          description: `Sale Return: ${reason}`,
        });
      }
    }

    sale.status = "Refunded";
    await sale.save();

    return res.json({ success: true, sale });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/sales/:id (Edit Sale Order)
router.put("/:id", authMiddleware, async (req, res) => {
  try {
    const { customerName, customerPhone, paymentMethod, notes, status, paidAmount } = req.body;
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, error: "Sale not found" });

    if (customerName !== undefined) sale.customerName = customerName;
    if (customerPhone !== undefined) sale.customerPhone = customerPhone;
    if (paymentMethod !== undefined) sale.paymentMethod = paymentMethod;
    if (notes !== undefined) sale.notes = notes;
    if (paidAmount !== undefined) {
      sale.paidAmount = Number(paidAmount);
      sale.remainingBalance = Math.max(0, sale.grandTotal - Number(paidAmount));
    }
    // An explicit status selected by the user must always win over the
    // auto-complete rule below (otherwise a status-only edit gets reset).
    if (status !== undefined) {
      sale.status = status;
    } else if (paidAmount !== undefined && sale.remainingBalance === 0) {
      sale.status = "Completed";
    }

    await sale.save();
    return res.json({ success: true, sale });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/sales/:id (Delete Sale Order & optionally restore inventory)
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, error: "Sale not found" });

    // Restore stock if sale was not cancelled or refunded already
    if (sale.status !== "Cancelled" && sale.status !== "Refunded") {
      for (const item of sale.items) {
        if (item.productId) {
          await Product.findByIdAndUpdate(item.productId, {
            $inc: { currentStock: item.baseQuantity || item.quantity },
          });
        }
      }
    }

    // Remove associated payments, warranties
    await Payment.deleteMany({ saleId: sale._id });
    await Warranty.deleteMany({ saleId: sale._id });
    await Sale.findByIdAndDelete(sale._id);

    return res.json({ success: true, message: "Sale deleted and inventory restored" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

