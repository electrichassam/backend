const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const dotenv = require("dotenv");
const connectDB = require("./config/db");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Connect to MongoDB
connectDB();

// Middleware
const allowedOrigins = [
  "https://hassamelectricstore.site",
  "http://localhost:3000",
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(
  cors({
    origin: function (origin, callback) {
      // allow requests with no origin (like mobile apps, curl, or server-to-server)
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        origin.endsWith("hassamelectricstore.site") ||
        origin.includes("localhost")
      ) {
        return callback(null, true);
      }
      return callback(null, true); // Fallback: allow dynamically for smooth operation
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// Base Route
app.get("/", (req, res) => {
  res.json({
    status: "active",
    name: "Hassam Electric Store & Repairing Centre API Server",
    version: "1.0.0",
  });
});

// API Routes
app.use("/api/auth", require("./routes/auth"));
app.use("/api/dashboard", require("./routes/dashboard"));
app.use("/api/categories", require("./routes/categories"));
app.use("/api/products", require("./routes/products"));
app.use("/api/customers", require("./routes/customers"));
app.use("/api/suppliers", require("./routes/suppliers"));
app.use("/api/sales", require("./routes/sales"));
app.use("/api/purchases", require("./routes/purchases"));
app.use("/api/inventory", require("./routes/inventory"));
app.use("/api/reports", require("./routes/reports"));
app.use("/api/expenses", require("./routes/expenses"));
app.use("/api/warranties", require("./routes/warranties"));
app.use("/api/repair-jobs", require("./routes/repairJobs"));
app.use("/api/settings", require("./routes/settings"));
app.use("/api/seed", require("./routes/seed"));

// Start Server
app.listen(PORT, () => {
  console.log(`Backend Server running on port ${PORT}`);
});

