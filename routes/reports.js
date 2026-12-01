const express = require("express");
const router = express.Router();
const Sale = require("../models/Sale");
const Purchase = require("../models/Purchase");
const Expense = require("../models/Expense");
const Customer = require("../models/Customer");
const RepairJob = require("../models/RepairJob");

// GET /api/reports/sales
router.get("/sales", async (req, res) => {
  try {
    const { range = "30days", startDate: sParam, endDate: eParam } = req.query;
    let startDate = new Date();
    let endDate = new Date();
    endDate.setHours(23, 59, 59, 999);

    if (range === "today") startDate.setHours(0, 0, 0, 0);
    else if (range === "yesterday") {
      startDate.setDate(startDate.getDate() - 1);
      startDate.setHours(0, 0, 0, 0);
      endDate.setDate(endDate.getDate() - 1);
      endDate.setHours(23, 59, 59, 999);
    } else if (range === "7days") {
      startDate.setDate(startDate.getDate() - 7);
      startDate.setHours(0, 0, 0, 0);
    } else if (range === "thisMonth") {
      startDate = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    } else if (range === "custom" && sParam && eParam) {
      startDate = new Date(sParam);
      endDate = new Date(eParam);
      endDate.setHours(23, 59, 59, 999);
    } else {
      startDate.setDate(startDate.getDate() - 30);
      startDate.setHours(0, 0, 0, 0);
    }

    const sales = await Sale.find({
      status: { $nin: ["Cancelled", "Refunded"] },
      createdAt: { $gte: startDate, $lte: endDate },
    }).sort({ createdAt: 1 });

    let totalRevenue = 0;
    let totalItemsSold = 0;
    let totalReceived = 0;
    let totalOutstanding = 0;
    let totalCOGS = 0;

    const productSalesMap = {};

    for (const sale of sales) {
      totalRevenue += sale.grandTotal;
      totalReceived += sale.paidAmount;
      totalOutstanding += sale.remainingBalance;

      for (const item of sale.items) {
        totalItemsSold += item.quantity;
        const cogs = (item.purchaseCost || 0) * (item.baseQuantity || item.quantity);
        totalCOGS += cogs;

        const prodKey = item.productId.toString();
        if (!productSalesMap[prodKey]) {
          productSalesMap[prodKey] = {
            name: item.productName,
            sku: item.sku,
            qty: 0,
            revenue: 0,
            cogs: 0,
          };
        }
        productSalesMap[prodKey].qty += item.quantity;
        productSalesMap[prodKey].revenue += item.total;
        productSalesMap[prodKey].cogs += cogs;
      }
    }

    const grossProfit = totalRevenue - totalCOGS;
    const topProducts = Object.values(productSalesMap).map((p) => ({
      ...p,
      grossProfit: p.revenue - p.cogs,
    }));

    return res.json({
      success: true,
      summary: {
        totalRevenue,
        totalOrders: sales.length,
        totalItemsSold,
        totalReceived,
        totalOutstanding,
        totalCOGS,
        grossProfit,
      },
      topProducts,
      sales,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/reports/profit
router.get("/profit", async (req, res) => {
  try {
    const { range = "30days", startDate: sParam, endDate: eParam } = req.query;
    let startDate = new Date();
    let endDate = new Date();
    endDate.setHours(23, 59, 59, 999);

    if (range === "today") startDate.setHours(0, 0, 0, 0);
    else if (range === "7days") startDate.setDate(startDate.getDate() - 7);
    else if (range === "thisMonth") startDate = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    else startDate.setDate(startDate.getDate() - 30);

    const [sales, expenses] = await Promise.all([
      Sale.find({ status: { $nin: ["Cancelled", "Refunded"] }, createdAt: { $gte: startDate, $lte: endDate } }),
      Expense.find({ date: { $gte: startDate, $lte: endDate } }),
    ]);

    let totalRevenue = 0;
    let totalCOGS = 0;
    for (const s of sales) {
      totalRevenue += s.grandTotal;
      for (const it of s.items) totalCOGS += (it.purchaseCost || 0) * (it.baseQuantity || it.quantity);
    }

    const grossProfit = totalRevenue - totalCOGS;
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;
    const profitMargin = totalRevenue > 0 ? ((netProfit / totalRevenue) * 100).toFixed(1) : 0;

    const expenseByCategory = {};
    for (const e of expenses) {
      expenseByCategory[e.category] = (expenseByCategory[e.category] || 0) + e.amount;
    }

    return res.json({
      success: true,
      summary: {
        totalRevenue,
        totalCOGS,
        grossProfit,
        totalExpenses,
        netProfit,
        profitMargin: Number(profitMargin),
      },
      expenseByCategory,
      expenses,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/reports/purchases
router.get("/purchases", async (req, res) => {
  try {
    const purchases = await Purchase.find().sort({ createdAt: -1 });
    const totalPurchases = purchases.reduce((sum, p) => sum + p.totalAmount, 0);
    const totalPaid = purchases.reduce((sum, p) => sum + p.paidAmount, 0);
    const totalPayable = purchases.reduce((sum, p) => sum + p.remainingBalance, 0);

    return res.json({
      success: true,
      summary: { totalPurchases, totalPaid, totalPayable, purchaseCount: purchases.length },
      purchases,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/reports/customers
router.get("/customers", async (req, res) => {
  try {
    const customers = await Customer.find().sort({ remainingBalance: -1 });
    const totalDue = customers.reduce((sum, c) => sum + (c.remainingBalance || 0), 0);
    const totalPurchases = customers.reduce((sum, c) => sum + (c.totalPurchases || 0), 0);
    const totalPaid = customers.reduce((sum, c) => sum + (c.totalPaid || 0), 0);
    const dueCustomers = customers.filter((c) => c.remainingBalance > 0);

    return res.json({
      success: true,
      summary: { totalDue, totalPurchases, totalPaid, dueCustomersCount: dueCustomers.length },
      customers: dueCustomers,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/reports/repairing
router.get("/repairing", async (req, res) => {
  try {
    const repairJobs = await RepairJob.find().sort({ createdAt: -1 });
    const totalJobs = repairJobs.length;
    const completedJobs = repairJobs.filter((j) => j.status === "Completed" || j.status === "Delivered").length;
    const pendingJobs = repairJobs.filter((j) => j.status === "Pending" || j.status === "In Progress").length;
    const revenue = repairJobs.reduce((sum, j) => sum + (j.paidAmount || 0), 0);

    return res.json({
      success: true,
      summary: { totalJobs, completedJobs, pendingJobs, revenue },
      repairJobs,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/reports/record
router.delete("/record", async (req, res) => {
  try {
    const { type, id } = req.body;
    if (!type || !id) return res.status(400).json({ success: false, error: "Type and ID required" });

    // Accept both singular ("sale") and plural ("sales") record types.
    const rawType = String(type).toLowerCase();
    const recordType = rawType.endsWith("s") ? rawType : `${rawType}s`;

    if (recordType === "sales") {
      await Sale.findByIdAndDelete(id);
    } else if (recordType === "purchases") {
      await Purchase.findByIdAndDelete(id);
    } else if (recordType === "expenses") {
      await Expense.findByIdAndDelete(id);
    } else if (recordType === "repairs") {
      await RepairJob.findByIdAndDelete(id);
    } else {
      return res.status(400).json({ success: false, error: "Invalid record type" });
    }

    return res.json({ success: true, message: "Record deleted from system" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

