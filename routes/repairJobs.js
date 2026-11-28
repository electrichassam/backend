const express = require("express");
const router = express.Router();
const RepairJob = require("../models/RepairJob");
const authMiddleware = require("../middleware/auth");

// GET /api/repair-jobs
router.get("/", async (req, res) => {
  try {
    const { search, status } = req.query;
    const query = {};
    if (search) {
      query.$or = [
        { repairJobNumber: { $regex: search, $options: "i" } },
        { customerName: { $regex: search, $options: "i" } },
        { deviceType: { $regex: search, $options: "i" } },
      ];
    }
    if (status && status !== "All") query.status = status;

    const repairJobs = await RepairJob.find(query).sort({ createdAt: -1 });
    return res.json({ success: true, repairJobs });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/repair-jobs
router.post("/", authMiddleware, async (req, res) => {
  try {
    const body = req.body;
    const count = await RepairJob.countDocuments();
    const repairJobNumber = `HES-REP-${(count + 1).toString().padStart(4, "0")}`;

    const estimatedCost = Number(body.estimatedCost) || 0;
    const finalCost = Number(body.finalCost) || estimatedCost;
    const paidAmount = Number(body.paidAmount) || 0;
    const remainingBalance = Math.max(0, finalCost - paidAmount);

    const job = await RepairJob.create({
      repairJobNumber,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      deviceType: body.deviceType,
      issueDescription: body.issueDescription,
      status: body.status || "Pending",
      estimatedCost,
      finalCost,
      paidAmount,
      remainingBalance,
      technicianName: body.technicianName || "Ustad Aslam Electrician",
      notes: body.notes,
    });

    return res.status(201).json({ success: true, repairJob: job });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

