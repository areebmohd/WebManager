import { MongoClient } from "mongodb";
import dns from "node:dns";

let connection;
async function connect() {
  const uri = process.env.MONGODB_URI;
  const options = { serverSelectionTimeoutMS: 10000 };
  const client = new MongoClient(uri, options);
  try {
    return await client.connect();
  } catch (error) {
    await client.close();
    // A local resolver can refuse Atlas SRV queries while ordinary DNS still works.
    // Keep the driver's SRV, TLS and replica-set checks intact on the retry.
    if (
      error.code !== "ECONNREFUSED" ||
      !["querySrv", "queryTxt"].includes(error.syscall) ||
      !uri.startsWith("mongodb+srv://") ||
      !new URL(uri).hostname.endsWith(".mongodb.net")
    )
      throw error;
    dns.setServers(["1.1.1.1", "8.8.8.8"]);
    return new MongoClient(uri, options).connect();
  }
}
export async function database() {
  if (!connection)
    connection = connect().catch((error) => {
      connection = null;
      throw error;
    });
  return (await connection).db("ashu_websites");
}
