CREATE TABLE events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    venue TEXT NOT NULL,
    category TEXT NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    ticket_price_minor INTEGER NOT NULL,
    capacity INTEGER NOT NULL,
    available_seats INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT events_code_not_empty
        CHECK (LENGTH(TRIM(event_code)) > 0),

    CONSTRAINT events_code_normalized
        CHECK (event_code = UPPER(TRIM(event_code))),

    CONSTRAINT events_name_not_empty
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT events_venue_not_empty
        CHECK (LENGTH(TRIM(venue)) > 0),

    CONSTRAINT events_category_not_empty
        CHECK (LENGTH(TRIM(category)) > 0),

    CONSTRAINT events_price_valid
        CHECK (ticket_price_minor >= 0),

    CONSTRAINT events_capacity_valid
        CHECK (capacity >= 0),

    CONSTRAINT events_available_seats_valid
        CHECK (
            available_seats >= 0
            AND available_seats <= capacity
        )
);

CREATE FUNCTION normalize_event_code()
RETURNS TRIGGER AS $$
BEGIN
    NEW.event_code := UPPER(TRIM(NEW.event_code));
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER events_normalize_code
BEFORE INSERT OR UPDATE OF event_code ON events
FOR EACH ROW
EXECUTE FUNCTION normalize_event_code();