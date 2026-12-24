import { signup } from "./signup.js";
import express from "express"
import cors from "cors"
import { pool } from "./config/db.js";


const app = express()
const PORT = Number(process.env.BACKEND_PORT) || 4000;

pool
app.use (cors());
app.use (express.json());
app.post("/api/signup", signup);

app. get("/api/health", (req, res)=>{
    res.json({
        status: "success",
        message: "CareFlow API is running", 
    });

});

app.get("/api/db-health", async(req, res )=>{
    try{
        const result = await pool.query("SELECT NOW()")

        res.json({
            status:"connected",
            databaseTime: result.rows[0].now,
        })

    }
    catch(error){
        console.error(error)
        res.status(500).json({
      status: "disconnected",
    });

    }
})

app.listen (PORT, "0.0.0.0", ()=>{
    console.log(`Server runnng on ${PORT}`);
})
