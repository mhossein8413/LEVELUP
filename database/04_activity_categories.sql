-- ==================================================
-- LEVEL UP DATABASE
-- TABLE 04: ACTIVITY CATEGORIES
-- DBMS: PostgreSQL
-- ==================================================

BEGIN;


-- ==============================================
-- CREATE TABLE
-- ==============================================

CREATE TABLE public.activity_categories (

    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Category Information
    name VARCHAR(100) NOT NULL,

    description TEXT,

    icon VARCHAR(100),

    -- Category Status
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    -- Creation Timestamp
    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,


    -- ==========================================
    -- CONSTRAINTS
    -- ==========================================

    CONSTRAINT uq_activity_categories_name
        UNIQUE (name),

    CONSTRAINT chk_activity_categories_name
        CHECK (BTRIM(name) <> ''),

    CONSTRAINT chk_activity_categories_icon
        CHECK (
            icon IS NULL OR BTRIM(icon) <> ''
        )

);


-- ==============================================
-- TABLE COMMENTS
-- ==============================================

COMMENT ON TABLE public.activity_categories IS
'Stores the main activity categories of LEVEL UP';

COMMENT ON COLUMN public.activity_categories.icon IS
'Optional Material Symbols icon identifier';

COMMENT ON COLUMN public.activity_categories.is_active IS
'Indicates whether the category is available for new activities';


COMMIT;