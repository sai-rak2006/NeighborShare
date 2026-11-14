"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

const MIGRATIONS_DIRECTORY = path.join(__dirname, "..", "migrations");
const ADVISORY_LOCK_KEY = [1314084946, 1];
const REQUIRED_DATABASE_COMMENT = "NeighborShare disposable test database";
const REQUIRED_TEST_VARIABLES = [
    "TEST_DB_HOST",
    "TEST_DB_PORT",
    "TEST_DB_NAME",
    "TEST_DB_USER",
    "TEST_DB_PASSWORD"
];

function getTestDatabaseConfig() {
    const missing = REQUIRED_TEST_VARIABLES.filter((name) => {
        const value = process.env[name];
        return typeof value !== "string" || value.trim() === "";
    });

    if (missing.length > 0) {
        throw new Error(
            `Missing required test database variables: ${missing.join(", ")}`
        );
    }

    const values = Object.fromEntries(
        REQUIRED_TEST_VARIABLES.map((name) => [name, process.env[name]])
    );
    const placeholderPattern =
        /(?:your_|replace[-_ ]?with|placeholder|example|change[-_ ]?me|<[^>]+>)/i;
    const obviousPlaceholderPattern =
        /^(password|secret|test|changeme|change me|default|none|null|undefined)$/i;
    const placeholders = Object.entries(values)
        .filter(([, value]) =>
            placeholderPattern.test(value) ||
            obviousPlaceholderPattern.test(value.trim())
        )
        .map(([name]) => name);

    if (placeholders.length > 0) {
        throw new Error(
            `Test database configuration contains placeholder values: ${placeholders.join(", ")}`
        );
    }

    if (!/_test$/i.test(values.TEST_DB_NAME)) {
        throw new Error("TEST_DB_NAME must end with _test");
    }

    if (!/_test$/i.test(values.TEST_DB_USER)) {
        throw new Error("TEST_DB_USER must end with _test");
    }

    if (!/^\d+$/.test(values.TEST_DB_PORT)) {
        throw new Error("TEST_DB_PORT must be an integer between 1 and 65535");
    }

    const port = Number(values.TEST_DB_PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("TEST_DB_PORT must be an integer between 1 and 65535");
    }

    return {
        host: values.TEST_DB_HOST,
        port,
        database: values.TEST_DB_NAME,
        user: values.TEST_DB_USER,
        password: values.TEST_DB_PASSWORD
    };
}

function getMigrations() {
    const files = fs.readdirSync(MIGRATIONS_DIRECTORY)
        .filter((file) => /^\d+_[a-z0-9_-]+\.sql$/i.test(file))
        .sort((left, right) => {
            const leftVersion = BigInt(left.match(/^\d+/)[0]);
            const rightVersion = BigInt(right.match(/^\d+/)[0]);
            return leftVersion < rightVersion ? -1 : leftVersion > rightVersion ? 1 : 0;
        });

    const versions = new Set();
    return files.map((name) => {
        const version = name.match(/^\d+/)[0];
        if (versions.has(version)) {
            throw new Error(`Duplicate migration version: ${version}`);
        }
        versions.add(version);

        const sql = fs.readFileSync(path.join(MIGRATIONS_DIRECTORY, name), "utf8");
        if (sql.trim() === "") {
            throw new Error(`Migration is empty: ${name}`);
        }
        assertTransactionControlIsAbsent(sql, name);

        return {
            version,
            name,
            sql,
            checksum: crypto.createHash("sha256").update(sql).digest("hex")
        };
    });
}

function assertTransactionControlIsAbsent(sql, name) {
    const transactionCommands = new Set([
        "ABORT",
        "BEGIN",
        "COMMIT",
        "END",
        "PREPARE",
        "ROLLBACK",
        "START"
    ]);

    let index = 0;
    let statementStart = true;

    while (index < sql.length) {
        const char = sql[index];
        const next = sql[index + 1];

        if (/\s/.test(char)) {
            index += 1;
            continue;
        }

        if (char === "-" && next === "-") {
            index += 2;
            while (index < sql.length && sql[index] !== "\n") {
                index += 1;
            }
            continue;
        }

        if (char === "/" && next === "*") {
            index += 2;
            let depth = 1;
            while (index < sql.length && depth > 0) {
                if (sql[index] === "/" && sql[index + 1] === "*") {
                    depth += 1;
                    index += 2;
                } else if (sql[index] === "*" && sql[index + 1] === "/") {
                    depth -= 1;
                    index += 2;
                } else {
                    index += 1;
                }
            }
            if (depth !== 0) {
                throw new Error(`Unterminated comment in migration: ${name}`);
            }
            continue;
        }

        if (char === "$") {
            const delimiter = sql.slice(index).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/);
            if (delimiter) {
                const closingIndex = sql.indexOf(delimiter[0], index + delimiter[0].length);
                if (closingIndex === -1) {
                    throw new Error(`Unterminated dollar-quoted string in migration: ${name}`);
                }
                index = closingIndex + delimiter[0].length;
                statementStart = false;
                continue;
            }
        }

        if (char === "'") {
            const escapeString =
                index > 0 &&
                /[eE]/.test(sql[index - 1]) &&
                (index < 2 || !/[A-Za-z0-9_$]/.test(sql[index - 2]));
            index += 1;
            let closed = false;
            while (index < sql.length) {
                if (escapeString && sql[index] === "\\") {
                    index += 2;
                } else if (sql[index] === "'" && sql[index + 1] === "'") {
                    index += 2;
                } else if (sql[index] === "'") {
                    index += 1;
                    closed = true;
                    break;
                } else {
                    index += 1;
                }
            }
            if (!closed) {
                throw new Error(`Unterminated string in migration: ${name}`);
            }
            statementStart = false;
            continue;
        }

        if (char === '"') {
            index += 1;
            let closed = false;
            while (index < sql.length) {
                if (sql[index] === '"' && sql[index + 1] === '"') {
                    index += 2;
                } else if (sql[index] === '"') {
                    index += 1;
                    closed = true;
                    break;
                } else {
                    index += 1;
                }
            }
            if (!closed) {
                throw new Error(`Unterminated quoted identifier in migration: ${name}`);
            }
            statementStart = false;
            continue;
        }

        if (char === ";") {
            statementStart = true;
            index += 1;
            continue;
        }

        if (statementStart && /[A-Za-z_]/.test(char)) {
            const match = sql.slice(index).match(/^[A-Za-z_][A-Za-z0-9_$]*/);
            const keyword = match[0].toUpperCase();
            if (transactionCommands.has(keyword)) {
                throw new Error(`Migration must not control its own transaction: ${name}`);
            }
            statementStart = false;
            index += match[0].length;
            continue;
        }

        statementStart = false;
        index += 1;
    }
}

async function assertDatabaseIsEmpty(client) {
    const result = await client.query(`
        SELECT
            (
                SELECT count(*)
                FROM pg_catalog.pg_class AS c
                JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
                WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
                  AND n.nspname NOT LIKE 'pg_toast%'
            ) AS relation_count,
            (
                SELECT count(*)
                FROM pg_catalog.pg_proc AS p
                JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
                WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
                  AND n.nspname NOT LIKE 'pg_toast%'
            ) AS function_count,
            (
                SELECT count(*)
                FROM pg_catalog.pg_type AS t
                JOIN pg_catalog.pg_namespace AS n ON n.oid = t.typnamespace
                WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
                  AND n.nspname NOT LIKE 'pg_toast%'
                  AND t.typtype IN ('c', 'd', 'e', 'm', 'r')
                  AND NOT EXISTS (
                      SELECT 1
                      FROM pg_catalog.pg_class AS c
                      WHERE c.reltype = t.oid
                  )
            ) AS custom_type_count,
            (
                SELECT count(*)
                FROM pg_catalog.pg_namespace AS n
                WHERE n.nspname NOT IN ('pg_catalog', 'information_schema', 'public')
                  AND n.nspname NOT LIKE 'pg_toast%'
            ) AS extra_schema_count,
            (
                SELECT count(*)
                FROM pg_catalog.pg_extension
                WHERE extname <> 'plpgsql'
            ) AS extension_count,
            (
                SELECT count(*)
                FROM pg_catalog.pg_event_trigger
            ) AS event_trigger_count
    `);
    const counts = Object.values(result.rows[0]).map(Number);
    if (counts.some((count) => count !== 0)) {
        throw new Error(
            "Target database is not empty; refusing to run migrations. Use a newly provisioned disposable test database."
        );
    }
}

async function verifyAppliedMigrations(client, migrations) {
    const tableResult = await client.query(
        "SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists"
    );
    const trackingTableExists = tableResult.rows[0].exists;

    if (!trackingTableExists) {
        await assertDatabaseIsEmpty(client);
        return new Map();
    }

    const result = await client.query(
        `SELECT version, name, checksum
         FROM public.schema_migrations
         ORDER BY version`
    );
    const availableByVersion = new Map(
        migrations.map((migration) => [migration.version, migration])
    );
    const applied = new Map();

    for (const row of result.rows) {
        const migration = availableByVersion.get(row.version);
        if (!migration) {
            throw new Error(
                `Database contains unknown applied migration version: ${row.version}`
            );
        }
        if (row.name !== migration.name || row.checksum !== migration.checksum) {
            throw new Error(
                `Applied migration metadata does not match local file for version ${row.version}`
            );
        }
        applied.set(row.version, row);
    }

    if (applied.size === 0) {
        throw new Error(
            "Migration tracking table exists without applied migrations; refusing to assume the database is disposable and empty."
        );
    }

    return applied;
}

function redactErrorMessage(error, config) {
    let message = error && typeof error.message === "string"
        ? error.message
        : "Unknown migration error";

    for (const value of Object.values(config)) {
        if (typeof value === "string" && value.length > 0) {
            message = message.split(value).join("[redacted]");
        }
    }
    return message;
}

async function runMigrations() {
    const config = getTestDatabaseConfig();
    const migrations = getMigrations();
    if (migrations.length === 0) {
        throw new Error("No migration files were found");
    }

    const pool = new Pool(config);
    let client;
    let lockAcquired = false;

    try {
        client = await pool.connect();
        const identityResult = await client.query(`
            SELECT
                current_database() AS database_name,
                current_user AS database_user,
                current_setting('server_version') AS server_version,
                current_setting('server_version_num')::integer AS server_version_num,
                to_regnamespace('public') IS NOT NULL AS public_schema_exists,
                (
                    SELECT shobj_description(d.oid, 'pg_database')
                    FROM pg_catalog.pg_database AS d
                    WHERE d.datname = current_database()
                ) AS database_comment,
                (
                    SELECT rolsuper OR rolcreatedb OR rolcreaterole
                    FROM pg_catalog.pg_roles
                    WHERE rolname = current_user
                ) AS role_has_elevated_privileges
        `);
        const identity = identityResult.rows[0];

        if (identity.database_name !== config.database) {
            throw new Error("Connected database does not match TEST_DB_NAME");
        }
        if (identity.database_user !== config.user) {
            throw new Error("Connected role does not match TEST_DB_USER");
        }
        if (identity.server_version_num < 140000) {
            throw new Error(
                `PostgreSQL 14 or newer is required; server reports ${identity.server_version}`
            );
        }
        if (!identity.public_schema_exists) {
            throw new Error("Target database is missing the public schema");
        }
        if (identity.database_comment !== REQUIRED_DATABASE_COMMENT) {
            throw new Error(
                `Target database must be explicitly marked with the comment "${REQUIRED_DATABASE_COMMENT}"`
            );
        }
        if (identity.role_has_elevated_privileges) {
            throw new Error(
                "Migration role must not have superuser, database-creation, or role-creation privileges"
            );
        }

        process.stdout.write(
            `Verified test database ${identity.database_name}, role ${identity.database_user}, PostgreSQL ${identity.server_version}.\n`
        );

        await client.query(
            "SELECT pg_advisory_lock($1, $2)",
            ADVISORY_LOCK_KEY
        );
        lockAcquired = true;

        const applied = await verifyAppliedMigrations(client, migrations);

        for (const migration of migrations) {
            if (applied.has(migration.version)) {
                process.stdout.write(
                    `Already applied ${migration.version} ${migration.name}.\n`
                );
                continue;
            }

            await client.query("BEGIN");
            let transactionStarted = true;
            try {
                await client.query(`
                    CREATE TABLE IF NOT EXISTS public.schema_migrations (
                        version text PRIMARY KEY,
                        name text NOT NULL,
                        checksum text NOT NULL
                            CHECK (checksum ~ '^[0-9a-f]{64}$'),
                        applied_at timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
                    )
                `);
                await client.query(migration.sql);
                await client.query(
                    `INSERT INTO public.schema_migrations (version, name, checksum)
                     VALUES ($1, $2, $3)`,
                    [migration.version, migration.name, migration.checksum]
                );
                await client.query("COMMIT");
                transactionStarted = false;
                process.stdout.write(
                    `Applied ${migration.version} ${migration.name}.\n`
                );
            } catch (error) {
                if (transactionStarted) {
                    try {
                        await client.query("ROLLBACK");
                    } catch (rollbackError) {
                        process.stderr.write(
                            `Migration rollback failed (code: ${rollbackError.code || "unknown"}).\n`
                        );
                    }
                }
                throw error;
            }
        }
    } finally {
        try {
            if (client && lockAcquired) {
                try {
                    await client.query(
                        "SELECT pg_advisory_unlock($1, $2)",
                        ADVISORY_LOCK_KEY
                    );
                } finally {
                    client.release();
                }
            } else if (client) {
                client.release();
            }
        } finally {
            await pool.end();
        }
    }
}

if (require.main === module) {
    let config;
    try {
        config = getTestDatabaseConfig();
    } catch (error) {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
    }

    if (config) {
        runMigrations().catch((error) => {
            process.stderr.write(
                `Migration failed: ${redactErrorMessage(error, config)}\n`
            );
            process.exitCode = 1;
        });
    }
}

module.exports = {
    getTestDatabaseConfig,
    getMigrations,
    assertTransactionControlIsAbsent,
    runMigrations
};
