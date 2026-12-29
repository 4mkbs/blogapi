import dotenv from "dotenv";
import express from "express";
import connectDB, { waitForDB } from "./config/db.js";
import createApp from "./config/createApp.js";

dotenv.config();

// Starts early. Requests wait for it, and try again if it fails.
connectDB().catch((error) => console.error(`Error: ${error.message}`));

// Vercel only accepts a start file that imports express itself
const app = createApp(express().use(waitForDB));
const PORT = process.env.PORT || 5000;

app.listen(PORT, () =>
  console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`)
);
