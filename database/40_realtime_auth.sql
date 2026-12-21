-- LEVELUP: one-time authentication tickets for browser WebSocket connections.
-- The raw ticket is never stored; the application stores only SHA-256 hashes.

CREATE TABLE IF NOT EXISTS public.websocket_auth_tickets (
    token_hash CHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ NULL,
    CONSTRAINT ck_websocket_ticket_expiry
        CHECK (expires_at > created_at),
    CONSTRAINT ck_websocket_ticket_consumed
        CHECK (consumed_at IS NULL OR consumed_at >= created_at)
);

CREATE INDEX IF NOT EXISTS idx_websocket_auth_tickets_expiry
    ON public.websocket_auth_tickets (expires_at);

CREATE INDEX IF NOT EXISTS idx_websocket_auth_tickets_user_created
    ON public.websocket_auth_tickets (user_id, created_at DESC);
