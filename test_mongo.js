require('dotenv').config({ path: 'functions/.env' });
const { MongoClient } = require('mongodb');

async function testConnection() {
    const uri = process.env.MONGODB_URI;
    console.log("Testing URI:", uri.replace(/:([^:@]+)@/, ':****@')); // Hide password

    if (!uri) {
        console.error("No URI found in functions/.env");
        return;
    }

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
