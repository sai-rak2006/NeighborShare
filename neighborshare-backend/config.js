const path = require("path");
const dotenv = require("dotenv");

function loadEnv() {
    dotenv.config({ path: path.join(__dirname, ".env") });
}

function requireEnv(names) {
    const missing = names.filter((name) => {
        const value = process.env[name];
        return typeof value !== "string" || value.trim() === "";
    });

    if (missing.length > 0) {
        throw new Error(
            `Missing required environment variables: ${missing.join(", ")}`
        );
    }

    return Object.fromEntries(
        names.map((name) => [name, process.env[name]])
    );
}

function getDatabaseConfig() {
    if (process.env.NODE_ENV === "test") {
        const testConfig = requireEnv([
            "TEST_DB_HOST",
            "TEST_DB_PORT",
            "TEST_DB_NAME",
            "TEST_DB_USER",
            "TEST_DB_PASSWORD"
        ]);

        const placeholderPattern =
            /(?:your_|replace[-_ ]?with|placeholder|example|change[-_ ]?me|<[^>]+>)/i;
        const obviousPlaceholderPattern =
            /^(password|secret|test|changeme|change me|default|none|null|undefined)$/i;
        const placeholderValues = Object.entries(testConfig)
            .filter(([, value]) =>
                placeholderPattern.test(value) ||
                obviousPlaceholderPattern.test(value.trim())
            )
            .map(([name]) => name);

        if (placeholderValues.length > 0) {
            throw new Error(
                `Test database configuration contains placeholder values: ${placeholderValues.join(", ")}`
            );
        }

        if (!/_test$/i.test(testConfig.TEST_DB_NAME)) {
            throw new Error("TEST_DB_NAME must end with _test");
        }

        if (!/_test$/i.test(testConfig.TEST_DB_USER)) {
            throw new Error("TEST_DB_USER must end with _test");
        }

        const port = Number(testConfig.TEST_DB_PORT);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            throw new Error("TEST_DB_PORT must be an integer between 1 and 65535");
        }

        return {
            host: testConfig.TEST_DB_HOST,
            port,
            database: testConfig.TEST_DB_NAME,
            user: testConfig.TEST_DB_USER,
            password: testConfig.TEST_DB_PASSWORD
        };
    }

    const { DB_USER, DB_HOST, DB_NAME, DB_PASSWORD, DB_PORT } = requireEnv([
        "DB_USER",
        "DB_HOST",
        "DB_NAME",
        "DB_PASSWORD",
        "DB_PORT"
    ]);

    const port = Number(DB_PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("DB_PORT must be an integer between 1 and 65535");
    }

    return {
        user: DB_USER,
        host: DB_HOST,
        database: DB_NAME,
        password: DB_PASSWORD,
        port
    };
}

module.exports = { loadEnv, requireEnv, getDatabaseConfig };
