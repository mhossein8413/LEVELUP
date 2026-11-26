
BEGIN;

-- 1. Add last-read timestamp to challenge participants.
ALTER TABLE public.challenge_participants
ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ NULL;


-- 2. Create challenge messages table.
CREATE TABLE public.challenge_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    challenge_id UUID NOT NULL,
    sender_id UUID NOT NULL,

    body TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ NULL,

    CONSTRAINT fk_challenge_messages_challenge
        FOREIGN KEY (challenge_id)
        REFERENCES public.challenges(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_challenge_messages_sender
        FOREIGN KEY (sender_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_challenge_messages_body
        CHECK (CHAR_LENGTH(BTRIM(body)) > 0),

    CONSTRAINT chk_challenge_messages_deleted_at
        CHECK (
            deleted_at IS NULL
            OR deleted_at >= created_at
        )
);


-- 3. Index for retrieving messages of a challenge.
CREATE INDEX idx_challenge_messages_challenge_created
ON public.challenge_messages (
    challenge_id,
    created_at DESC,
    id DESC
);


-- 4. Validate that the sender is an active participant.
CREATE OR REPLACE FUNCTION public.validate_challenge_message_sender()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.challenge_participants cp
        WHERE cp.challenge_id = NEW.challenge_id
          AND cp.user_id = NEW.sender_id
          AND cp.status = 'active'
    ) THEN
        RAISE EXCEPTION
            'Only active challenge participants can send messages.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


CREATE TRIGGER trg_validate_challenge_message_sender
BEFORE INSERT OR UPDATE OF challenge_id, sender_id
ON public.challenge_messages
FOR EACH ROW
EXECUTE FUNCTION public.validate_challenge_message_sender();


-- 5. Automatically update updated_at when a message changes.
CREATE TRIGGER trg_challenge_messages_updated_at
BEFORE UPDATE ON public.challenge_messages
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();


COMMIT;
