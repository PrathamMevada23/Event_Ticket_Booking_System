ALTER TABLE users
    ADD COLUMN email TEXT NOT NULL UNIQUE,
    ADD COLUMN password_hash TEXT NOT NULL,
    ADD COLUMN role TEXT NOT NULL DEFAULT 'customer',
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    ADD CONSTRAINT users_email_normalized
        CHECK (email = LOWER(TRIM(email))),

    ADD CONSTRAINT users_email_not_empty
        CHECK (LENGTH(email) > 0),

    ADD CONSTRAINT users_role_valid
        CHECK (role IN ('customer', 'admin'));


CREATE FUNCTION normalize_user_email()
RETURNS TRIGGER AS $$
BEGIN
    NEW.email := LOWER(TRIM(NEW.email));
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


CREATE TRIGGER users_normalize_email
BEFORE INSERT OR UPDATE OF email ON users
FOR EACH ROW
EXECUTE FUNCTION normalize_user_email();