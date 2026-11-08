import express from "express"
import cors from "cors"


const app = express()
const PORT = Number(process.env.BACKEND_PORT) || 4000;


app.use (cors());
app.use (express.json());

app. get("/api/health", (req, res)=>{
    res.json({
        status: "success",
        message: "CareFlow API is running", 
    });

});

app.listen (PORT, "0.0.0.0", ()=>{
    console.log(`Server runnng on ${PORT}`);
})
