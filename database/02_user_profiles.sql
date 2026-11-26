-- ==================================================
-- LEVEL UP DATABASE
-- TABLE 02: USER PROFILES
-- DBMS: PostgreSQL
-- ==================================================

BEGIN;


-- ==============================================
-- CREATE TABLE
-- ==============================================

CREATE TABLE public.user_profiles (

    -- Primary Key and Foreign Key
    user_id UUID PRIMARY KEY,

    -- Profile Information
    display_name VARCHAR(100),

    avatar_url VARCHAR(500) NOT NULL,

    bio TEXT,

    timezone VARCHAR(100) NOT NULL DEFAULT 'UTC',

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,


    -- ==========================================
    -- FOREIGN KEY
    -- ==========================================

    CONSTRAINT fk_user_profiles_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,


    -- ==========================================
    -- CHECK CONSTRAINTS
    -- ==========================================

    CONSTRAINT chk_user_profiles_display_name
        CHECK (
            display_name IS NULL
            OR BTRIM(display_name) <> ''
        ),

    CONSTRAINT chk_user_profiles_avatar
        CHECK (
            BTRIM(avatar_url) <> ''
        ),

    CONSTRAINT chk_user_profiles_timezone
        CHECK (
            BTRIM(timezone) <> ''
        )

);


-- ==============================================
-- FUNCTION: AUTO UPDATE TIMESTAMP
-- ==============================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$

BEGIN

    NEW.updated_at = CURRENT_TIMESTAMP;

    RETURN NEW;

END;

$$;


-- ==============================================
-- TRIGGER
-- ==============================================

CREATE TRIGGER trg_user_profiles_updated_at

BEFORE UPDATE ON public.user_profiles

FOR EACH ROW

EXECUTE FUNCTION public.set_updated_at();


-- ==============================================
-- TABLE COMMENTS
-- ==============================================

COMMENT ON TABLE public.user_profiles IS
'Stores additional profile information for LEVEL UP users';

COMMENT ON COLUMN public.user_profiles.avatar_url IS
'Required profile image URL or storage path';

COMMENT ON COLUMN public.user_profiles.bio IS
'Personal description of the user';

COMMENT ON COLUMN public.user_profiles.timezone IS
'User timezone identifier';


COMMIT;