const { afterEach, beforeEach, describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { getDatabaseConfig } = require("../config");

const environmentKeys = [
    "NODE_ENV",
    "TEST_DB_HOST",
    "TEST_DB_PORT",
    "TEST_DB_NAME",
    "TEST_DB_USER",
    "TEST_DB_PASSWORD",
    "DB_HOST",
    "DB_PORT",
    "DB_NAME",
    "DB_USER",
    "DB_PASSWORD"
];

describe("database configuration", { concurrency: false }, () => {
    let originalEnvironment;

    beforeEach(() => {
        originalEnvironment = new Map(
            environmentKeys.map((key) => [key, process.env[key]])
        );

        for (const key of environmentKeys) {
            delete process.env[key];
        }

        process.env.NODE_ENV = "test";
    });

    afterEach(() => {
        for (const [key, value] of originalEnvironment) {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        }
    });

    function setValidTestEnvironment() {
        process.env.TEST_DB_HOST = "127.0.0.1";
        process.env.TEST_DB_PORT = "5432";
        process.env.TEST_DB_NAME = "neighborshare_unit_test";
        process.env.TEST_DB_USER = "neighborshare_runner_test";
        process.env.TEST_DB_PASSWORD = "unit-test-only-credential-9f3c";
    }

    test("test mode requires each TEST_DB_* variable", () => {
        for (const name of [
            "TEST_DB_HOST",
            "TEST_DB_PORT",
            "TEST_DB_NAME",
            "TEST_DB_USER",
            "TEST_DB_PASSWORD"
        ]) {
            setValidTestEnvironment();
            delete process.env[name];

            assert.throws(
                () => getDatabaseConfig(),
                (error) => error.message.includes(name)
            );
        }
    });

    test("missing test variables are rejected", () => {
        assert.throws(
            () => getDatabaseConfig(),
            /Missing required environment variables:/
        );
    });

    test("development DB_* variables cannot substitute for test variables", () => {
        process.env.DB_HOST = "127.0.0.1";
        process.env.DB_PORT = "5432";
        process.env.DB_NAME = "neighborshare";
        process.env.DB_USER = "development_role";
        process.env.DB_PASSWORD = "development-only-credential";

        assert.throws(
            () => getDatabaseConfig(),
            (error) =>
                error.message.includes("TEST_DB_HOST") &&
                error.message.includes("TEST_DB_PASSWORD")
        );
    });

    test("test database names must end with _test", () => {
        setValidTestEnvironment();
        process.env.TEST_DB_NAME = "neighborshare_unit";

        assert.throws(() => getDatabaseConfig(), /TEST_DB_NAME must end with _test/);
    });

    test("test database roles must end with _test", () => {
        setValidTestEnvironment();
        process.env.TEST_DB_USER = "neighborshare_runner";

        assert.throws(() => getDatabaseConfig(), /TEST_DB_USER must end with _test/);
    });

    test("invalid test database ports are rejected", () => {
        for (const port of ["not-a-port", "5432.5", "0", "65536"]) {
            setValidTestEnvironment();
            process.env.TEST_DB_PORT = port;

            assert.throws(
                () => getDatabaseConfig(),
                /TEST_DB_PORT must be an integer between 1 and 65535/
            );
        }
    });

    test("obvious placeholder test passwords are rejected", () => {
        for (const password of ["password", "changeme", "your_password"]) {
            setValidTestEnvironment();
            process.env.TEST_DB_PASSWORD = password;

            assert.throws(
                () => getDatabaseConfig(),
                /Test database configuration contains placeholder values/
            );
        }
    });

    test("valid test database configuration is accepted", () => {
        setValidTestEnvironment();

        const config = getDatabaseConfig();

        assert.equal(config.host, "127.0.0.1");
        assert.equal(config.port, 5432);
        assert.equal(config.database, "neighborshare_unit_test");
        assert.equal(config.user, "neighborshare_runner_test");
        assert.equal(config.password, "unit-test-only-credential-9f3c");
    });
});
