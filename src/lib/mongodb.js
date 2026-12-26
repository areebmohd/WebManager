import { MongoClient } from "mongodb";
let connection;
export async function database() {
  if (!connection) {
    const client = new MongoClient(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 7000,
    });
    connection = client.connect().catch((error) => {
      connection = null;
      throw error;
    });
  }
  return (await connection).db("ashu_websites");
}
