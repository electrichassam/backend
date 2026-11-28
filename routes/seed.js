const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Category = require("../models/Category");
const Product = require("../models/Product");
const Customer = require("../models/Customer");
const Supplier = require("../models/Supplier");
const Expense = require("../models/Expense");
const RepairJob = require("../models/RepairJob");
const Settings = require("../models/Settings");
const StockMovement = require("../models/StockMovement");

router.post("/", async (req, res) => {
  try {
    // 1. Settings
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({
        businessName: "Hassam Electric Store & Repairing Centre",
        address: "Shop # 12, Main Electric Market, Circular Road, Lahore, Pakistan",
        phone: "+92 300 8765432",
        currency: "PKR",
        currencySymbol: "Rs.",
      });
    }

    // 2. Admin User
    const adminEmail = process.env.ADMIN_EMAIL || "admin@hassamelectric.com";
    const adminPass = process.env.ADMIN_PASSWORD || "admin123";
    let admin = await User.findOne({ email: adminEmail.toLowerCase() });
    if (!admin) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(adminPass, salt);
      await User.create({
        name: "Hassam Electric Admin",
        email: adminEmail.toLowerCase(),
        password: hashedPassword,
        role: "admin",
        status: "active",
      });
    }

    // 3. Categories
    const categories = [
      { name: "Electric Fans", subcategories: ["Ceiling Fans", "Pedestal Fans", "Exhaust Fans"] },
      { name: "Electric Wires & Cables", subcategories: ["3/29 Single Core", "7/29 Single Core", "7/36"] },
      { name: "Bulbs & Lamps", subcategories: ["12W LED Bulbs", "18W LED Bulbs"] },
      { name: "Circuit Breakers & Distribution", subcategories: ["Single Pole MCB", "Double Pole MCB"] },
      { name: "Motors & Pumps", subcategories: ["0.5 HP Water Pump", "1 HP Motor"] },
      { name: "Switches & Sockets", subcategories: ["Gang Switches", "Piano Switches"] },
      { name: "Electrical Accessories", subcategories: ["Tape & Insulators", "Extension Boards"] },
    ];
    for (const c of categories) {
      await Category.findOneAndUpdate({ name: c.name }, { $setOnInsert: c }, { upsert: true });
    }

    // 4. Products
    const products = [
      {
        name: 'Pak Fan 56" Royal Deluxe Ceiling Fan Copper',
        sku: "FAN-PAK-56",
        barcode: "89640001001",
        category: "Electric Fans",
        brand: "Pak Fan",
        purchasePrice: 6500,
        salePrice: 7800,
        wholesalePrice: 7300,
        currentStock: 34,
        minStockAlert: 5,
        unit: "Piece",
        warrantyDuration: "2 Years",
      },
      {
        name: 'Royal Deluxe Energy Saver Inverter Ceiling Fan 56"',
        sku: "FAN-ROY-56-INV",
        barcode: "89640001002",
        category: "Electric Fans",
        brand: "Royal Fans",
        purchasePrice: 8800,
        salePrice: 10500,
        wholesalePrice: 9900,
        currentStock: 18,
        minStockAlert: 5,
        unit: "Piece",
        warrantyDuration: "3 Years",
      },
      {
        name: "Pakistan Cables 7/29 Pure Copper Single Core Coil (90 Meters)",
        sku: "CBL-PKC-729",
        barcode: "89640002001",
        category: "Electric Wires & Cables",
        brand: "Pakistan Cables",
        purchasePrice: 14500,
        salePrice: 16800,
        wholesalePrice: 15900,
        currentStock: 14,
        minStockAlert: 3,
        unit: "Roll",
        warrantyDuration: "Lifetime Copper Guarantee",
      },
      {
        name: "GM Cables 3/29 Pure Copper Single Core Coil (90 Meters)",
        sku: "CBL-GM-329",
        barcode: "89640002002",
        category: "Electric Wires & Cables",
        brand: "GM Cables",
        purchasePrice: 9200,
        salePrice: 10800,
        wholesalePrice: 10200,
        currentStock: 22,
        minStockAlert: 4,
        unit: "Roll",
        warrantyDuration: "Lifetime Copper Guarantee",
      },
      {
        name: "Philips 12W LED Bulb B22 Pin Warm White",
        sku: "BLB-PHI-12W-PIN",
        barcode: "89640003001",
        category: "Bulbs & Lamps",
        brand: "Philips",
        purchasePrice: 320,
        salePrice: 450,
        wholesalePrice: 390,
        currentStock: 120,
        minStockAlert: 15,
        unit: "Piece",
        warrantyDuration: "1 Year",
      },
      {
        name: "Schneider 16A Single Pole Circuit Breaker MCB",
        sku: "BRK-SCH-16A-1P",
        barcode: "89640004001",
        category: "Circuit Breakers & Distribution",
        brand: "Schneider Electric",
        purchasePrice: 550,
        salePrice: 750,
        wholesalePrice: 650,
        currentStock: 60,
        minStockAlert: 10,
        unit: "Piece",
        warrantyDuration: "1 Year",
      },
      {
        name: "Golden Water Pump 1.0 HP Heavy Copper Motor",
        sku: "MTR-GLD-1HP",
        barcode: "89640005001",
        category: "Motors & Pumps",
        brand: "Golden Pumps",
        purchasePrice: 13500,
        salePrice: 16500,
        wholesalePrice: 15200,
        currentStock: 8,
        minStockAlert: 2,
        unit: "Piece",
        warrantyDuration: "1 Year",
      },
    ];

    for (const p of products) {
      const existing = await Product.findOne({ sku: p.sku });
      if (!existing) {
        const created = await Product.create({ ...p, status: "active" });
        await StockMovement.create({
          productId: created._id,
          productName: created.name,
          sku: created.sku,
          type: "ADJUSTMENT_ADD",
          quantity: created.currentStock,
          previousStock: 0,
          newStock: created.currentStock,
          referenceNumber: "INITIAL_SEED",
          notes: "Initial inventory setup",
        });
      }
    }

    // 5. Customers
    const customers = [
      {
        name: "Muhammad Tariq Electric Works",
        phone: "+92 301 4455667",
        customerType: "Wholesale",
        totalPurchases: 68500,
        totalPaid: 56000,
        remainingBalance: 12500,
      },
      {
        name: "Haji Abdul Rehman Builder",
        phone: "+92 322 7788990",
        customerType: "Wholesale",
        totalPurchases: 145000,
        totalPaid: 121000,
        remainingBalance: 24000,
      },
      {
        name: "Kashif Butt",
        phone: "+92 333 1122334",
        customerType: "Retail",
        totalPurchases: 18200,
        totalPaid: 18200,
        remainingBalance: 0,
      },
    ];
    for (const c of customers) {
      await Customer.findOneAndUpdate({ phone: c.phone }, { $setOnInsert: c }, { upsert: true });
    }

    // 6. Suppliers
    const suppliers = [
      {
        name: "Sheikh Fan Distribution",
        companyName: "Sheikh Fan Distribution Co.",
        phone: "+92 300 4123456",
        totalPurchases: 380000,
        totalPaid: 335000,
        remainingBalance: 45000,
      },
      {
        name: "Malik Wire & Cable Agency",
        companyName: "Pakistan Cables Regional Dealer",
        phone: "+92 321 8234567",
        totalPurchases: 290000,
        totalPaid: 258000,
        remainingBalance: 32000,
      },
    ];
    for (const s of suppliers) {
      await Supplier.findOneAndUpdate({ phone: s.phone }, { $setOnInsert: s }, { upsert: true });
    }

    return res.json({ success: true, message: "Backend database seeded successfully!" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.get("/", async (req, res) => {
  return router.handle(req, res);
});

module.exports = router;

