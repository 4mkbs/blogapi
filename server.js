import dotenv from "dotenv";
import express from "express";
import connectDB from "./config/db.js";
import createApp from "./config/createApp.js";

dotenv.config();

connectDB();

// Vercel only accepts a start file that imports express itself
const app = createApp(express());
const PORT = process.env.PORT || 5000;

app.listen(PORT, () =>
  console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`)
);
