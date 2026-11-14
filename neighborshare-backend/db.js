const { Pool } = require("pg");
const { loadEnv, getDatabaseConfig } = require("./config");

loadEnv();

const databaseConfig = getDatabaseConfig();
const pool = new Pool(databaseConfig);

module.exports = pool;