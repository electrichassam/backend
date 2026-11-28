const express = require("express");
const router = express.Router();
const Sale = require("../models/Sale");
const Purchase = require("../models/Purchase");
const Product = require("../models/Product");
const Customer = require("../models/Customer");
const Supplier = require("../models/Supplier");
const Expense = require("../models/Expense");
const RepairJob = require("../models/RepairJob");

// GET /api/dashboard
router.get("/", async (req, res) => {
  try {
    const { range = "thisMonth", startDate: sParam, endDate: eParam } = req.query;

    let startDate = new Date();
    let endDate = new Date();
    endDate.setHours(23, 59, 59, 999);

    if (range === "today") {
      startDate.setHours(0, 0, 0, 0);
    } else if (range === "yesterday") {
      startDate.setDate(startDate.getDate() - 1);
      startDate.setHours(0, 0, 0, 0);
      endDate.setDate(endDate.getDate() - 1);
      endDate.setHours(23, 59, 59, 999);
    } else if (range === "7days") {
      startDate.setDate(startDate.getDate() - 7);
      startDate.setHours(0, 0, 0, 0);
    } else if (range === "30days") {
      startDate.setDate(startDate.getDate() - 30);
      startDate.setHours(0, 0, 0, 0);
    } else if (range === "custom" && sParam && eParam) {
      startDate = new Date(sParam);
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(eParam);
      endDate.setHours(23, 59, 59, 999);
    } else {
      // Default: thisMonth
      startDate = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    const [
      filteredSales,
      filteredPurchases,
      filteredExpenses,
      todaySales,
      monthSales,
      allProducts,
      allCustomers,
      allSuppliers,
      recentOrders,
      recentPurchases,
      recentCustomers,
    ] = await Promise.all([
      Sale.find({ status: { $nin: ["Cancelled", "Refunded"] }, createdAt: { $gte: startDate, $lte: endDate } }).lean(),
      Purchase.find({ status: { $ne: "Cancelled" }, createdAt: { $gte: startDate, $lte: endDate } }).lean(),
      Expense.find({ date: { $gte: startDate, $lte: endDate } }).lean(),
      Sale.find({ status: { $nin: ["Cancelled", "Refunded"] }, createdAt: { $gte: todayStart } }).select("grandTotal").lean(),
      Sale.find({ status: { $nin: ["Cancelled", "Refunded"] }, createdAt: { $gte: monthStart } }).select("grandTotal").lean(),
      Product.find({ status: "active" }).select("name sku currentStock minStockAlert purchasePrice unit").lean(),
      Customer.find().select("name phone remainingBalance createdAt").lean(),
      Supplier.find().select("remainingBalance").lean(),
      Sale.find().sort({ createdAt: -1 }).limit(6).lean(),
      Purchase.find().sort({ createdAt: -1 }).limit(6).lean(),
      Customer.find().sort({ createdAt: -1 }).limit(5).lean(),
    ]);

    const todayTotalSales = todaySales.reduce((sum, s) => sum + (s.grandTotal || 0), 0);
    const todayTotalOrders = todaySales.length;
    const monthlySales = monthSales.reduce((sum, s) => sum + (s.grandTotal || 0), 0);

    const totalRevenue = filteredSales.reduce((sum, s) => sum + (s.grandTotal || 0), 0);
    const totalPurchases = filteredPurchases.reduce((sum, p) => sum + (p.totalAmount || 0), 0);
    const totalExpenses = filteredExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

    let totalCOGS = 0;
    for (const sale of filteredSales) {
      for (const item of sale.items || []) {
        totalCOGS += (item.purchaseCost || 0) * (item.baseQuantity || item.quantity || 1);
      }
    }

    const grossProfit = totalRevenue - totalCOGS;
    const netProfit = grossProfit - totalExpenses;

    let currentStockValue = 0;
    const lowStockProducts = [];
    for (const p of allProducts) {
      currentStockValue += Math.max(0, p.currentStock || 0) * (p.purchasePrice || 0);
      if ((p.currentStock || 0) <= (p.minStockAlert || 5)) {
        lowStockProducts.push(p);
      }
    }

    const customerOutstanding = allCustomers.reduce((sum, c) => sum + (c.remainingBalance || 0), 0);
    const supplierOutstanding = allSuppliers.reduce((sum, s) => sum + (s.remainingBalance || 0), 0);

    // 30-day or range sales trend chart
    const chartMap = {};
    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      const key = d.toISOString().slice(0, 10);
      chartMap[key] = { date: key.slice(5), sales: 0, purchases: 0, profit: 0 };
    }

    for (const s of filteredSales) {
      const key = s.createdAt ? new Date(s.createdAt).toISOString().slice(0, 10) : "";
      if (key && chartMap[key]) {
        chartMap[key].sales += s.grandTotal || 0;
        let sCost = 0;
        for (const it of s.items || []) {
          sCost += (it.purchaseCost || 0) * (it.baseQuantity || it.quantity || 1);
        }
        chartMap[key].profit += (s.grandTotal || 0) - sCost;
      }
    }

    for (const p of filteredPurchases) {
      const key = p.createdAt ? new Date(p.createdAt).toISOString().slice(0, 10) : "";
      if (key && chartMap[key]) {
        chartMap[key].purchases += p.totalAmount || 0;
      }
    }

    const salesTrendChart = Object.values(chartMap);

    // Top Selling Products
    const prodCounts = {};
    for (const s of filteredSales) {
      for (const item of s.items || []) {
        const id = (item.productId || item.productName || "unknown").toString();
        if (!prodCounts[id]) {
          prodCounts[id] = { name: item.productName, sku: item.sku, sold: 0, revenue: 0 };
        }
        prodCounts[id].sold += item.quantity || 0;
        prodCounts[id].revenue += item.total || 0;
      }
    }
    const topSellingProducts = Object.values(prodCounts)
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 5);

    return res.json({
      success: true,
      stats: {
        todayTotalSales,
        todayTotalOrders,
        monthlySales,
        totalRevenue,
        totalPurchases,
        totalProfit: netProfit,
        grossProfit,
        totalExpenses,
        currentStockValue,
        totalProducts: allProducts.length,
        totalCustomers: allCustomers.length,
        customerOutstanding,
        supplierOutstanding,
      },
      charts: {
        salesTrendChart,
      },
      tables: {
        recentOrders,
        topSellingProducts,
        lowStockProducts: lowStockProducts.slice(0, 6),
        recentCustomers,
        recentPurchases,
      },
    });
  } catch (error) {
    console.error("Dashboard error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
