CREATE TABLE bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE RESTRICT,

    tickets INTEGER NOT NULL,
    total_price_minor BIGINT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',
    booked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    cancelled_at TIMESTAMPTZ,

    CONSTRAINT bookings_tickets_valid
        CHECK (tickets > 0),

    CONSTRAINT bookings_total_price_valid
        CHECK (total_price_minor >= 0),

    CONSTRAINT bookings_status_valid
        CHECK (status IN ('confirmed', 'cancelled')),

    CONSTRAINT bookings_cancellation_valid
        CHECK (
            (status = 'confirmed' AND cancelled_at IS NULL)
            OR
            (
                status = 'cancelled'
                AND cancelled_at IS NOT NULL
                AND cancelled_at >= booked_at
            )
        )
);