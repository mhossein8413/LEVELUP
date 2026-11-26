-- =========================================
-- Table: activity_types
-- Description: Defines activity types within each category
-- =========================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;


CREATE TABLE public.activity_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    category_id UUID NOT NULL,

    name VARCHAR(100) NOT NULL,

    tracking_mode VARCHAR(20) NOT NULL,

    default_unit VARCHAR(30),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    description TEXT,

    -- Relationship with activity_categories
    CONSTRAINT fk_activity_types_category
        FOREIGN KEY (category_id)
        REFERENCES public.activity_categories(id)
        ON DELETE RESTRICT,

    -- Activity type name cannot be empty
    CONSTRAINT chk_activity_types_name_not_empty
        CHECK (BTRIM(name) <> ''),

    -- Allowed tracking modes
    CONSTRAINT chk_activity_types_tracking_mode
        CHECK (
            tracking_mode IN ('duration', 'count', 'quantity', 'boolean')
        ),

    -- Unit must be NULL for boolean
    -- Unit must be provided for all other tracking modes
    CONSTRAINT chk_activity_types_default_unit
        CHECK (
            (
                tracking_mode = 'boolean'
                AND default_unit IS NULL
            )
            OR
            (
                tracking_mode IN ('duration', 'count', 'quantity')
                AND default_unit IS NOT NULL
                AND BTRIM(default_unit) <> ''
            )
        )
);


-- Unique activity type name within each category.
-- Case-insensitive and ignores leading/trailing spaces.
CREATE UNIQUE INDEX uq_activity_types_category_name
    ON public.activity_types (
        category_id,
        LOWER(BTRIM(name))
    );


-- Table and column descriptions
COMMENT ON TABLE public.activity_types IS
    'Defines the types of activities available within each category.';

COMMENT ON COLUMN public.activity_types.tracking_mode IS
    'How the activity is tracked: duration, count, quantity, or boolean.';

COMMENT ON COLUMN public.activity_types.default_unit IS
    'Default measurement unit. NULL for boolean tracking mode.';

COMMENT ON COLUMN public.activity_types.is_active IS
    'Indicates whether this activity type is available for use.';