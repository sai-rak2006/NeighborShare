-- Candidate baseline derived from neighborshare-schema.sql.
-- The source dump's freshness and completeness have not been independently verified.
-- This migration preserves the reviewed candidate schema without application data.

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;

COMMENT ON EXTENSION btree_gist IS 'support for indexing common datatypes in GiST';

CREATE TABLE public.availability (
    availability_id uuid DEFAULT gen_random_uuid() NOT NULL,
    tool_id uuid NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    status character varying(20) NOT NULL,
    reason text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_availability_dates CHECK ((end_date >= start_date)),
    CONSTRAINT chk_availability_status CHECK (((status)::text = ANY ((ARRAY['RESERVED'::character varying, 'MAINTENANCE'::character varying, 'UNAVAILABLE'::character varying])::text[])))
);

CREATE TABLE public.bookings (
    booking_id uuid DEFAULT gen_random_uuid() NOT NULL,
    tool_id uuid NOT NULL,
    borrower_id uuid NOT NULL,
    lender_id uuid NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    number_of_days integer NOT NULL,
    daily_rate_snapshot numeric(10,2) NOT NULL,
    deposit_snapshot numeric(10,2) DEFAULT 0.00 NOT NULL,
    total_amount numeric(10,2) NOT NULL,
    status character varying(20) DEFAULT 'PENDING'::character varying NOT NULL,
    payment_status character varying(20) DEFAULT 'PENDING'::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_booking_dates CHECK ((end_date >= start_date)),
    CONSTRAINT chk_booking_days CHECK ((number_of_days > 0)),
    CONSTRAINT chk_booking_deposit CHECK ((deposit_snapshot >= (0)::numeric)),
    CONSTRAINT chk_booking_rate CHECK ((daily_rate_snapshot >= (0)::numeric)),
    CONSTRAINT chk_booking_status CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'CONFIRMED'::character varying, 'ACTIVE'::character varying, 'RETURN_REQUESTED'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying, 'REJECTED'::character varying])::text[]))),
    CONSTRAINT chk_booking_total CHECK ((total_amount >= (0)::numeric)),
    CONSTRAINT chk_payment_status CHECK (((payment_status)::text = ANY ((ARRAY['PENDING'::character varying, 'PAID'::character varying, 'REFUNDED'::character varying, 'FAILED'::character varying])::text[])))
);

CREATE TABLE public.notifications (
    notification_id uuid DEFAULT gen_random_uuid() NOT NULL,
    recipient_id uuid NOT NULL,
    booking_id uuid,
    notification_type character varying(30) NOT NULL,
    message text NOT NULL,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_notification_type CHECK (((notification_type)::text = ANY ((ARRAY['BOOKING_REQUEST'::character varying, 'BOOKING_ACCEPTED'::character varying, 'BOOKING_REJECTED'::character varying, 'BOOKING_CANCELLED'::character varying, 'PAYMENT_SUCCESS'::character varying, 'PAYMENT_FAILED'::character varying, 'RETURN_REMINDER'::character varying, 'DAMAGE_REPORTED'::character varying, 'SYSTEM'::character varying])::text[])))
);

CREATE TABLE public.payments (
    payment_id uuid DEFAULT gen_random_uuid() NOT NULL,
    booking_id uuid NOT NULL,
    payment_type character varying NOT NULL,
    amount numeric NOT NULL,
    status character varying NOT NULL,
    transaction_id character varying,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_payment_status CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'PAID'::character varying, 'REFUNDED'::character varying, 'FAILED'::character varying])::text[]))),
    CONSTRAINT chk_payment_type CHECK (((payment_type)::text = ANY ((ARRAY['RENTAL'::character varying, 'DEPOSIT'::character varying])::text[])))
);

CREATE TABLE public.tools (
    tool_id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    title character varying(150) NOT NULL,
    brand character varying(100),
    model character varying(100),
    description text,
    category character varying(50) NOT NULL,
    daily_rate numeric(10,2) NOT NULL,
    security_deposit numeric(10,2) DEFAULT 0.00 NOT NULL,
    condition character varying(30) NOT NULL,
    images text[],
    latitude numeric(9,6),
    longitude numeric(9,6),
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT daily_rate_non_negative CHECK ((daily_rate >= (0)::numeric)),
    CONSTRAINT security_deposit_non_negative CHECK ((security_deposit >= (0)::numeric))
);

CREATE TABLE public.users (
    user_id uuid DEFAULT gen_random_uuid() NOT NULL,
    full_name character varying(100) NOT NULL,
    email character varying(255) NOT NULL,
    phone_number character varying(15) NOT NULL,
    password_hash text,
    oauth_provider character varying(50),
    oauth_id character varying(255),
    profile_picture_url text,
    identity_verified boolean DEFAULT false NOT NULL,
    trust_rating numeric(3,2) DEFAULT 0.00 NOT NULL,
    street_address text,
    city character varying(100),
    postal_code character varying(10),
    latitude numeric(9,6),
    longitude numeric(9,6),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_login_at timestamp without time zone
);

ALTER TABLE ONLY public.availability
    ADD CONSTRAINT availability_pkey PRIMARY KEY (availability_id);

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_no_overlap EXCLUDE USING gist (tool_id WITH =, daterange(start_date, end_date, '[]'::text) WITH &&) WHERE (((status)::text = ANY ((ARRAY['CONFIRMED'::character varying, 'ACTIVE'::character varying])::text[])));

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_pkey PRIMARY KEY (booking_id);

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (notification_id);

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (payment_id);

ALTER TABLE ONLY public.tools
    ADD CONSTRAINT tools_pkey PRIMARY KEY (tool_id);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_phone_number_key UNIQUE (phone_number);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);

CREATE INDEX idx_availability_tool ON public.availability USING btree (tool_id);
CREATE INDEX idx_bookings_borrower ON public.bookings USING btree (borrower_id);
CREATE INDEX idx_bookings_lender ON public.bookings USING btree (lender_id);
CREATE INDEX idx_bookings_tool ON public.bookings USING btree (tool_id);
CREATE INDEX idx_notifications_recipient ON public.notifications USING btree (recipient_id);
CREATE INDEX idx_tools_category ON public.tools USING btree (category);
CREATE INDEX idx_tools_owner ON public.tools USING btree (owner_id);

ALTER TABLE ONLY public.availability
    ADD CONSTRAINT fk_availability_tool FOREIGN KEY (tool_id) REFERENCES public.tools(tool_id);

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT fk_booking_borrower FOREIGN KEY (borrower_id) REFERENCES public.users(user_id);

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT fk_booking_lender FOREIGN KEY (lender_id) REFERENCES public.users(user_id);

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT fk_booking_tool FOREIGN KEY (tool_id) REFERENCES public.tools(tool_id);

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT fk_notification_booking FOREIGN KEY (booking_id) REFERENCES public.bookings(booking_id);

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT fk_notification_recipient FOREIGN KEY (recipient_id) REFERENCES public.users(user_id);

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT fk_payment_booking FOREIGN KEY (booking_id) REFERENCES public.bookings(booking_id);

ALTER TABLE ONLY public.tools
    ADD CONSTRAINT fk_tool_owner FOREIGN KEY (owner_id) REFERENCES public.users(user_id);
