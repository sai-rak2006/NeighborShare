const { loadEnv, requireEnv } = require("./config");

loadEnv();
const requiredEnv = process.env.NODE_ENV === "test"
    ? ["JWT_SECRET"]
    : [
        "DB_USER",
        "DB_HOST",
        "DB_NAME",
        "DB_PASSWORD",
        "DB_PORT",
        "JWT_SECRET"
    ];
const { JWT_SECRET } = requireEnv(requiredEnv);

const express = require("express");
const pool = require("./db");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const authenticateToken = require("./middleware/auth");
const app = express();

app.use(express.json());


// =====================================================
// HOME / HEALTH CHECK
// =====================================================

app.get("/", (req, res) => {
    res.status(200).send("NeighborShare Backend is running!");
});


// =====================================================
// GET ALL TOOLS
// Supports:
// category, search, min_price, max_price,
// sort, limit, offset
// =====================================================

app.get("/tools", async (req, res) => {
    try {
        const {
            category,
            search,
            min_price,
            max_price,
            sort,
            limit,
            offset
        } = req.query;

        let query = `
            SELECT
                tool_id,
                owner_id,
                title,
                category,
                daily_rate,
                security_deposit,
                condition,
                description,
                brand,
                model,
                is_active
            FROM tools
        `;

        const values = [];
        const conditions = ["is_active = true"];

        if (category) {
            values.push(category);
            conditions.push(`category = $${values.length}`);
        }

        if (search) {
            values.push(`%${search}%`);
            conditions.push(`title ILIKE $${values.length}`);
        }

        if (min_price !== undefined) {
            values.push(Number(min_price));
            conditions.push(`daily_rate >= $${values.length}`);
        }

        if (max_price !== undefined) {
            values.push(Number(max_price));
            conditions.push(`daily_rate <= $${values.length}`);
        }

        if (conditions.length > 0) {
            query += " WHERE " + conditions.join(" AND ");
        }

        if (sort === "price_asc") {
            query += " ORDER BY daily_rate ASC";
        } else if (sort === "price_desc") {
            query += " ORDER BY daily_rate DESC";
        } else {
            query += " ORDER BY created_at DESC";
        }

        if (limit !== undefined) {
            query += ` LIMIT ${Number(limit)}`;
        }

        if (offset !== undefined) {
            query += ` OFFSET ${Number(offset)}`;
        }

        const result = await pool.query(query, values);

        res.status(200).json(result.rows);

    } catch (err) {
        console.error("Get tools error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// GET ONE TOOL BY ID
// GET /tools/:id
// =====================================================

app.get("/tools/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const result = await pool.query(
            `SELECT
                tool_id,
                owner_id,
                title,
                category,
                daily_rate,
                security_deposit,
                condition,
                description,
                brand,
                model,
                images,
                latitude,
                longitude,
                is_active,
                created_at,
                updated_at
             FROM tools
             WHERE tool_id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Tool not found"
            });
        }

        res.status(200).json(result.rows[0]);

    } catch (err) {
        console.error("Get tool error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// GET ONE BOOKING BY ID
// Protected by JWT
// =====================================================

app.get("/bookings/:id", authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const user_id = req.user.user_id;
        const result = await pool.query(
            `SELECT
                booking_id,
                tool_id,
                borrower_id,
                lender_id,
                start_date,
                end_date,
                number_of_days,
                daily_rate_snapshot,
                deposit_snapshot,
                total_amount,
                status,
                payment_status,
                created_at,
                updated_at
             FROM bookings
             WHERE booking_id = $1
               AND (borrower_id = $2 OR lender_id = $2)`,
            [id, user_id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "booking not found"
            });
        }

        res.status(200).json(result.rows[0]);

    } catch (err) {
        console.error("Get booking error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// CONFIRM BOOKING
// PUT /bookings/:id/status
// =====================================================
app.put("/bookings/:id/status", authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { status} = req.body;

        if (!status) {
            return res.status(400).json({
                error: "status is required"
            });
        }

        if (status !== "CONFIRMED") {
            return res.status(400).json({
                error: "Only CONFIRMED status is allowed"
            });
        }

        const bookingResult = await pool.query(
            `SELECT
                b.booking_id,
                b.status,
                b.tool_id,
                t.owner_id
             FROM bookings b
             JOIN tools t
               ON b.tool_id = t.tool_id
             WHERE b.booking_id = $1`,
            [id]
        );

        if (bookingResult.rows.length === 0) {
            return res.status(404).json({
                error: "Booking not found"
            });
        }

        const booking = bookingResult.rows[0];

        if (booking.status !== "PENDING") {
            return res.status(400).json({
                error: "Only pending bookings can be confirmed"
            });
        }
        if (booking.owner_id !== req.user.user_id) {
            return res.status(403).json({
                error: "Only the tool owner can confirm this booking"
            });
        }

        const result = await pool.query(
            `UPDATE bookings
             SET status = 'CONFIRMED',
                 updated_at = NOW()
             WHERE booking_id = $1
             RETURNING *`,
            [id]
        );

        res.status(200).json({
            message: "Booking confirmed successfully",
            booking: result.rows[0]
        });

    } catch (err) {
        console.error("Update booking status error:", err);

        if (err.code === "23P01") {
            return res.status(409).json({
                error: "Tool is already booked for the selected dates"
            });
        }

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// ACTIVATE BOOKING
// PUT /bookings/:id/activate
// =====================================================

app.put("/bookings/:id/activate", authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query(
            `SELECT booking_id, status, start_date, payment_status, borrower_id
             FROM bookings
             WHERE booking_id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Booking not found"
            });
        }

        if (result.rows[0].status !== "CONFIRMED") {
            return res.status(400).json({
                error: "Only confirmed bookings can be activated"
            });
        }

        if (result.rows[0].payment_status !== "PAID") {
            return res.status(400).json({
                error: "Payment must be completed before activation"
            });
        }
        if (result.rows[0].borrower_id !== req.user.user_id) {
            return res.status(403).json({
                error: "Only the borrower can activate the booking"
            });
        }
        const updateResult = await pool.query(
            `UPDATE bookings
             SET status = 'ACTIVE',
                 updated_at = NOW()
             WHERE booking_id = $1
             RETURNING *`,
            [id]
        );

        res.status(200).json({
            message: "Booking activated successfully",
            booking: updateResult.rows[0]
        });

    } catch (err) {
        console.error("Activate booking error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// REQUEST RETURN
// PUT /bookings/:id/return-request
// =====================================================
app.put("/bookings/:id/return-request", authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query(
            `SELECT booking_id, borrower_id, status
             FROM bookings
             WHERE booking_id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Booking not found"
            });
        }

        if (result.rows[0].status !== "ACTIVE") {
            return res.status(400).json({
                error: "Only active bookings can request a return"
            });
        }

        if (result.rows[0].borrower_id !== req.user.user_id) {
            return res.status(403).json({
                error: "Only the borrower can request a return"
            });
        }

        const updateResult = await pool.query(
            `UPDATE bookings
             SET status = 'RETURN_REQUESTED',
                 updated_at = NOW()
             WHERE booking_id = $1
             RETURNING *`,
            [id]
        );

        res.status(200).json({
            message: "Return requested successfully",
            booking: updateResult.rows[0]
        });

    } catch (err) {
        console.error("Return request error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// COMPLETE BOOKING (refund processing is not configured)
// PUT /bookings/:id/complete
// =====================================================
app.put("/bookings/:id/complete", authenticateToken, async (req, res) => {
    let client;
    let transactionStarted = false;

    try {
        const { id } = req.params;
        const user_id = req.user.user_id;

        client = await pool.connect();
        await client.query("BEGIN");
        transactionStarted = true;

        const result = await client.query(
            `SELECT booking_id, lender_id, status
             FROM bookings
             WHERE booking_id = $1
             FOR UPDATE`,
            [id]
        );

        if (result.rows.length === 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(404).json({
                error: "Booking not found"
            });
        }

        if (result.rows[0].status !== "RETURN_REQUESTED") {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(400).json({
                error: "Only return-requested bookings can be completed"
            });
        }

        if (result.rows[0].lender_id !== user_id) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(403).json({
                error: "Only the tool owner can complete the booking"
            });
        }

        const updateResult = await client.query(
            `UPDATE bookings
             SET status = 'COMPLETED',
                 updated_at = NOW()
             WHERE booking_id = $1
             RETURNING *`,
            [id]
        );

        await client.query("COMMIT");
        transactionStarted = false;

        res.status(200).json({
            message: "Booking completed successfully. The security deposit has not been refunded because verified refund processing is not configured.",
            booking: updateResult.rows[0]
        });

    } catch (err) {
        if (client && transactionStarted) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error("Complete booking rollback error:", rollbackError);
            }
        }

        console.error("Complete booking error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    } finally {
        if (client) {
            client.release();
        }
    }
});


// =====================================================
// REJECT BOOKING
// PUT /bookings/:id/reject
// =====================================================

app.put("/bookings/:id/reject", authenticateToken, async (req, res) => {
        try {
        const { id } = req.params;
        const user_id = req.user.user_id;
        if (!user_id) {
            return res.status(400).json({
                error: "user_id is required"
            });
        }

        const result = await pool.query(
            `SELECT booking_id, lender_id, status
             FROM bookings
             WHERE booking_id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Booking not found"
            });
        }

        if (result.rows[0].status !== "PENDING") {
            return res.status(400).json({
                error: "Only pending bookings can be rejected"
            });
        }

        if (result.rows[0].lender_id !== user_id) {
            return res.status(403).json({
                error: "Only the tool owner can reject the booking"
            });
        }

        const updateResult = await pool.query(
            `UPDATE bookings
             SET status = 'REJECTED',
                 updated_at = NOW()
             WHERE booking_id = $1
             RETURNING *`,
            [id]
        );

        res.status(200).json({
            message: "Booking rejected successfully",
            booking: updateResult.rows[0]
        });

    } catch (err) {
        console.error("Reject booking error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// CANCEL BOOKING
// JWT PROTECTED
// PUT /bookings/:id/cancel
// =====================================================

app.put("/bookings/:id/cancel", authenticateToken, async (req, res) => {
    let client;
    let transactionStarted = false;

    try {
        const { id } = req.params;

        client = await pool.connect();
        await client.query("BEGIN");
        transactionStarted = true;

        const result = await client.query(
            `SELECT booking_id, borrower_id, status, payment_status
             FROM bookings
             WHERE booking_id = $1
             FOR UPDATE`,
            [id]
        );

        if (result.rows.length === 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(404).json({
                error: "Booking not found"
            });
        }

        if (
            result.rows[0].status !== "PENDING" &&
            result.rows[0].status !== "CONFIRMED"
        ) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(400).json({
                error: "Only pending or confirmed bookings can be cancelled"
            });
        }

        // JWT identity is used here
        if (result.rows[0].borrower_id !== req.user.user_id) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(403).json({
                error: "Only the borrower can cancel the booking"
            });
        }

        const paymentsResult = await client.query(
            `SELECT payment_id, status
             FROM payments
             WHERE booking_id = $1
             FOR UPDATE`,
            [id]
        );

        if (
            result.rows[0].payment_status === "PAID" ||
            paymentsResult.rows.some((payment) => payment.status === "PAID")
        ) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(409).json({
                error: "Cancellation is blocked because verified refund processing is not configured for paid bookings"
            });
        }

        const updateResult = await client.query(
            `UPDATE bookings
             SET status = 'CANCELLED',
                 updated_at = NOW()
             WHERE booking_id = $1
             RETURNING *`,
            [id]
        );

        await client.query("COMMIT");
        transactionStarted = false;

        res.status(200).json({
            message: "Booking cancelled successfully",
            booking: updateResult.rows[0]
        });

    } catch (err) {
        if (client && transactionStarted) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error("Cancel booking rollback error:", rollbackError);
            }
        }

        console.error("Cancel booking error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    } finally {
        if (client) {
            client.release();
        }
    }
});


// =====================================================
// CREATE TOOL
// POST /tools
// =====================================================

app.post("/tools", authenticateToken, async (req, res) => {    try {
        const {
            title,
            category,
            daily_rate
        } = req.body;

        const owner_id = req.user.user_id;

        if (
            !title ||
            !category ||
            daily_rate === undefined
        ) {
            return res.status(400).json({
                error: "title, category, daily_rate and owner_id are required"
            });
        }

        if (
            Number(daily_rate) < 0 ||
            isNaN(Number(daily_rate))
        ) {
            return res.status(400).json({
                error: "daily_rate must be a valid non-negative number"
            });
        }

        const userResult = await pool.query(
            `SELECT user_id
             FROM users
             WHERE user_id = $1`,
            [owner_id]
        );

        if (userResult.rows.length === 0) {
            return res.status(404).json({
                error: "Owner does not exist"
            });
        }

        const result = await pool.query(
            `INSERT INTO tools
            (
                tool_id,
                owner_id,
                title,
                category,
                daily_rate,
                security_deposit,
                condition,
                is_active,
                created_at,
                updated_at
            )
            VALUES
            (
                gen_random_uuid(),
                $1,
                $2,
                $3,
                $4,
                0,
                'Good',
                true,
                NOW(),
                NOW()
            )
            RETURNING
                tool_id,
                owner_id,
                title,
                category,
                daily_rate,
                security_deposit,
                condition,
                is_active`,
            [
                owner_id,
                title,
                category,
                daily_rate
            ]
        );

        res.status(201).json(result.rows[0]);

    } catch (err) {
        console.error("Create tool error:", err);

        res.status(500).json({
            error: "title, category and daily_rate are required"
        });
    }
});


// =====================================================
// GET ALL BOOKINGS
// GET /bookings
// =====================================================

app.get("/bookings", authenticateToken, async (req, res) => {
    let client;

    try {
        const user_id = req.user.user_id;

        client = await pool.connect();
        const result = await client.query(`
            SELECT *
            FROM bookings
            WHERE borrower_id = $1
            OR lender_id = $1
            ORDER BY created_at DESC
        `, [user_id]);

        res.status(200).json(result.rows);

    } catch (err) {
        console.error("Get bookings error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    } finally {
        if (client) {
            client.release();
        }
    }
});


// =====================================================
// UPDATE TOOL
// PUT /tools/:id
// =====================================================
app.put("/tools/:id", authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;

        const {
            title,
            category,
            daily_rate
        } = req.body;

const user_id = req.user.user_id;

        if (
            !title ||
            !category ||
            daily_rate === undefined ||
            !user_id
        ) {
            return res.status(400).json({
                error: "title, category, daily_rate and user_id are required"
            });
        }

        if (
            Number(daily_rate) < 0 ||
            isNaN(Number(daily_rate))
        ) {
            return res.status(400).json({
                error: "daily_rate must be a valid non-negative number"
            });
        }

        const toolResult = await pool.query(
            `SELECT owner_id
             FROM tools
             WHERE tool_id = $1`,
            [id]
        );

        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: "Tool not found"
            });
        }

        if (toolResult.rows[0].owner_id !== user_id) {
            return res.status(403).json({
                error: "You are not authorized to update this tool"
            });
        }

        const result = await pool.query(
            `UPDATE tools
             SET
                title = $1,
                category = $2,
                daily_rate = $3,
                updated_at = NOW()
             WHERE tool_id = $4
             RETURNING
                tool_id,
                owner_id,
                title,
                category,
                daily_rate,
                updated_at`,
            [
                title,
                category,
                daily_rate,
                id
            ]
        );

        res.status(200).json(result.rows[0]);

    } catch (err) {
        console.error("Update tool error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// DELETE TOOL - SOFT DELETE
// DELETE /tools/:id
// =====================================================

app.delete("/tools/:id", authenticateToken, async (req, res) => {
        try {
        const { id } = req.params;
        const user_id = req.user.user_id;
        const toolResult = await pool.query(
            `SELECT tool_id, owner_id, title, is_active
             FROM tools
             WHERE tool_id = $1`,
            [id]
        );

        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: "Tool not found"
            });
        }

        const tool = toolResult.rows[0];

        if (tool.owner_id !== user_id) {
            return res.status(403).json({
                error: "You are not authorized to delete this tool"
            });
        }

        const result = await pool.query(
            `UPDATE tools
             SET is_active = false,
                 updated_at = NOW()
             WHERE tool_id = $1
             RETURNING
                tool_id,
                owner_id,
                title,
                is_active,
                updated_at`,
            [id]
        );

        res.status(200).json({
            message: "Tool deleted successfully",
            tool: result.rows[0]
        });

    } catch (err) {
        console.error("Delete tool error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// CREATE BOOKING
// POST /bookings
// =====================================================

app.post("/bookings", authenticateToken, async (req, res) => {    try {
        const {
            tool_id,
            start_date,
            end_date
        } = req.body;

        const borrower_id = req.user.user_id;
        if (!tool_id || !start_date || !end_date) {
            return res.status(400).json({
                error: "tool_id, start_date and end_date are required"
            });
        }

        const start = new Date(start_date);
        const end = new Date(end_date);

        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
            return res.status(400).json({
                error: "Invalid date format"
            });
        }

        if (start > end) {
            return res.status(400).json({
                error: "start_date cannot be after end_date"
            });
        }
        console.log("Received tool_id:", tool_id);
        const toolResult = await pool.query(
            `SELECT
                tool_id,
                owner_id,
                daily_rate,
                security_deposit,
                is_active
             FROM tools
             WHERE tool_id = $1`,
            [tool_id]
        );

        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: "Tool not found"
            });
        }

        const tool = toolResult.rows[0];

        if (!tool.is_active) {
            return res.status(400).json({
                error: "Tool is not available"
            });
        }

        if (tool.owner_id === borrower_id) {
            return res.status(400).json({
                error: "You cannot book your own tool"
            });
        }

        const borrowerResult = await pool.query(
            `SELECT user_id
             FROM users
             WHERE user_id = $1`,
            [borrower_id]
        );

        if (borrowerResult.rows.length === 0) {
            return res.status(404).json({
                error: "Borrower does not exist"
            });
        }

        const overlapResult = await pool.query(
            `SELECT booking_id
             FROM bookings
             WHERE tool_id = $1
               AND status IN ('CONFIRMED', 'ACTIVE')
               AND start_date <= $2
               AND end_date >= $3`,
            [tool_id, end_date, start_date]
        );

        console.log("Overlap bookings:", overlapResult.rows);

        if (overlapResult.rows.length > 0) {
            return res.status(409).json({
                error: "Tool is already booked for the selected dates"
            });
        }

        const millisecondsPerDay =
            1000 * 60 * 60 * 24;

        const numberOfDays =
            Math.floor((end - start) / millisecondsPerDay) + 1;

        const dailyRate = Number(tool.daily_rate);
        const deposit = Number(tool.security_deposit);

        const totalAmount =
            (dailyRate * numberOfDays) + deposit;

        const result = await pool.query(
            `INSERT INTO bookings
            (
                booking_id,
                tool_id,
                borrower_id,
                lender_id,
                start_date,
                end_date,
                number_of_days,
                daily_rate_snapshot,
                deposit_snapshot,
                total_amount,
                status,
                payment_status,
                created_at,
                updated_at
            )
            VALUES
            (
                gen_random_uuid(),
                $1,
                $2,
                $3,
                $4,
                $5,
                $6,
                $7,
                $8,
                $9,
                'PENDING',
                'PENDING',
                NOW(),
                NOW()
            )
            RETURNING *`,
            [
                tool_id,
                borrower_id,
                tool.owner_id,
                start_date,
                end_date,
                numberOfDays,
                dailyRate,
                deposit,
                totalAmount
            ]
        );

        res.status(201).json({
            message: "Booking created successfully",
            booking: result.rows[0]
        });

    } catch (err) {
        console.error("Create booking error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// PAYMENT SUCCESS (unavailable until verified provider processing is configured)
// PUT /bookings/:id/payment-success
// =====================================================
app.put("/bookings/:id/payment-success", authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const user_id = req.user.user_id;

        const result = await pool.query(
            `SELECT
                booking_id,
                borrower_id,
                status,
                payment_status
             FROM bookings
             WHERE booking_id = $1
            `,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Booking not found"
            });
        }

        const booking = result.rows[0];

        if (booking.borrower_id !== user_id) {
            return res.status(403).json({
                error: "Only the borrower can complete payment"
            });
        }

        if (booking.status !== "CONFIRMED") {
            return res.status(400).json({
                error: "Only confirmed bookings can be paid"
            });
        }

        if (booking.payment_status === "PAID") {
            return res.status(400).json({
                error: "Payment has already been completed"
            });
        }

        return res.status(503).json({
            error: "Verified payment processing is not configured"
        });

    } catch (err) {
        console.error("Payment success error:", err);

        return res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// LOGIN
// POST /login
// =====================================================

app.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: "email and password are required"
            });
        }

        const result = await pool.query(
            `SELECT
                user_id,
                full_name,
                email,
                password_hash
             FROM users
             WHERE email = $1`,
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: "Invalid email or password"
            });
        }

        const user = result.rows[0];

        const isMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!isMatch) {
            return res.status(401).json({
                error: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            {
                user_id: user.user_id,
                email: user.email
            },
            JWT_SECRET,
            {
                expiresIn: "1h"
            }
        );

        await pool.query(
            `UPDATE users
             SET last_login_at = NOW(),
                 updated_at = NOW()
             WHERE user_id = $1`,
            [user.user_id]
        );

        res.status(200).json({
            message: "Login successful",
            token: token,
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email
            }
        });

    } catch (err) {
        console.error("Login error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// CURRENT USER
// GET /me
// Protected by JWT
// =====================================================

app.get("/me", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                user_id,
                full_name,
                email
             FROM users
             WHERE user_id = $1`,
            [req.user.user_id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "User not found"
            });
        }

        res.status(200).json(result.rows[0]);

    } catch (err) {
        console.error("Get current user error:", err);

        res.status(500).json({
            error: "Internal server error"
        });
    }
});


// =====================================================
// START SERVER
// =====================================================

if (require.main === module) {
    app.listen(5000, () => {
        console.log("Server running on port 5000");
    });
}

module.exports = app;