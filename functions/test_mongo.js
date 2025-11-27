require('dotenv').config(); // Loads .env from current dir
const { MongoClient } = require('mongodb');

async function testConnection() {
    // Hardcode URI with encoded password to test
    const uri = "mongodb+srv://ngangaraphael310_db_user:TSMV21%40@tsmv2.k6bx6ru.mongodb.net";
    // const uri = process.env.MONGODB_URI;
    if (!uri) {
        console.error("No URI found in .env");
        return;
    }
    console.log("Testing URI:", uri.replace(/:([^:@]+)@/, ':****@')); // Hide password

    const client = new MongoClient(uri);

    try {
        await client.connect();
        console.log("Successfully connected to MongoDB!");
        const db = client.db(process.env.MONGODB_DB);
        const count = await db.collection('listings').countDocuments();
        console.log(`Found ${count} listings.`);
    } catch (err) {
        console.error("Connection failed:", err);
    } finally {
        await client.close();
    }
}

testConnection();
