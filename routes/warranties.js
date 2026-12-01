const express = require("express");
const router = express.Router();
const Warranty = require("../models/Warranty");
const authMiddleware = require("../middleware/auth");

// GET /api/warranties
router.get("/", async (req, res) => {
  try {
    const { search } = req.query;
    const query = {};
    if (search) {
      query.$or = [
        { warrantyNumber: { $regex: search, $options: "i" } },
        { invoiceNumber: { $regex: search, $options: "i" } },
        { customerName: { $regex: search, $options: "i" } },
        { customerPhone: { $regex: search, $options: "i" } },
        { serialNumber: { $regex: search, $options: "i" } },
        { productName: { $regex: search, $options: "i" } },
      ];
    }
    const warranties = await Warranty.find(query).sort({ createdAt: -1 });
    return res.json({ success: true, warranties });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/warranties/create (Manual Add Warranty)
router.post("/create", authMiddleware, async (req, res) => {
  try {
    const { productName, customerName, customerPhone, duration, serialNumber, invoiceNumber, notes } = req.body;
    if (!productName || !customerName) {
      return res.status(400).json({ success: false, error: "Product name and customer name required" });
    }

    const durationYears = parseInt(duration) || 1;
    const expiry = new Date();
    expiry.setFullYear(expiry.getFullYear() + durationYears);

    const count = await Warranty.countDocuments();
    const warrantyNumber = `WAR-${Date.now().toString().slice(-6)}-${(count + 1).toString().padStart(3, "0")}`;

    const warranty = await Warranty.create({
      warrantyNumber,
      invoiceNumber: invoiceNumber || `MANUAL-${Date.now().toString().slice(-4)}`,
      productId: "000000000000000000000000",
      productName,
      customerName,
      customerPhone: customerPhone || "",
      duration: duration || "1 Year",
      expiryDate: expiry,
      serialNumber: serialNumber || "",
      status: "Active",
    });

    return res.status(201).json({ success: true, warranty });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/warranties/:id
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    await Warranty.findByIdAndDelete(req.params.id);
    return res.json({ success: true, message: "Warranty record deleted" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/warranties (claim)
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { warrantyId, reason, resolution } = req.body;
    const warranty = await Warranty.findById(warrantyId);
    if (!warranty) return res.status(404).json({ success: false, error: "Warranty not found" });

    warranty.claims.push({ claimDate: new Date(), reason, resolution });
    warranty.status = "Claimed";
    await warranty.save();

    return res.json({ success: true, warranty });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

