--
-- PostgreSQL database dump
--

\restrict jBhR7Ut0WXE2mXjlw5PMpvKopBGm9T8rL830s2LNiNKVd56VrbhhtTfIP5XMeND

-- Dumped from database version 19.0
-- Dumped by pg_dump version 19.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: btree_gist; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;


--
-- Name: EXTENSION btree_gist; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION btree_gist IS 'support for indexing common datatypes in GiST';


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: calculate_activity_break_duration(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.calculate_activity_break_duration() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.end_at IS NULL THEN
        NEW.duration_seconds := NULL;
    ELSE
        NEW.duration_seconds :=
            FLOOR(
                EXTRACT(EPOCH FROM (NEW.end_at - NEW.start_at))
            )::INTEGER;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION public.calculate_activity_break_duration() OWNER TO postgres;

--
-- Name: prevent_habit_activity_type_change_with_goals(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.prevent_habit_activity_type_change_with_goals() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.activity_type_id IS DISTINCT FROM OLD.activity_type_id
       AND EXISTS (
           SELECT 1
           FROM public.habit_goals
           WHERE habit_id = OLD.id
       )
    THEN
        RAISE EXCEPTION
            'Activity type cannot be changed after goals have been created for this habit.';
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION public.prevent_habit_activity_type_change_with_goals() OWNER TO postgres;

--
-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.set_updated_at() OWNER TO postgres;

--
-- Name: validate_activity_record(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.validate_activity_record() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_habit_user_id UUID;
    v_habit_activity_type_id UUID;
    v_tracking_mode VARCHAR(20);
BEGIN

    -- Get the tracking mode of the selected activity type
    SELECT atp.tracking_mode
    INTO v_tracking_mode
    FROM public.activity_types AS atp
    WHERE atp.id = NEW.activity_type_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'The selected activity type does not exist.';
    END IF;


    -- If the record is connected to a habit,
    -- make sure that habit belongs to the same user
    -- and has the same activity type.

    IF NEW.habit_id IS NOT NULL THEN

        SELECT h.user_id, h.activity_type_id
        INTO v_habit_user_id, v_habit_activity_type_id
        FROM public.habits AS h
        WHERE h.id = NEW.habit_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'The selected habit does not exist.';
        END IF;

        IF v_habit_user_id <> NEW.user_id THEN
            RAISE EXCEPTION
                'The selected habit does not belong to this user.';
        END IF;

        IF v_habit_activity_type_id <> NEW.activity_type_id THEN
            RAISE EXCEPTION
                'The activity type must match the habit activity type.';
        END IF;

    END IF;


    -- Validate recorded values according to tracking_mode

    IF v_tracking_mode = 'duration' THEN

        IF NEW.duration_seconds IS NULL THEN
            RAISE EXCEPTION
                'Duration-based activities require duration_seconds.';
        END IF;

        IF NEW.quantity IS NOT NULL OR NEW.unit IS NOT NULL THEN
            RAISE EXCEPTION
                'Duration-based activities cannot use quantity or unit.';
        END IF;


    ELSIF v_tracking_mode IN ('count', 'quantity') THEN

        IF NEW.quantity IS NULL OR NEW.unit IS NULL THEN
            RAISE EXCEPTION
                'Count and quantity activities require quantity and unit.';
        END IF;

        IF NEW.duration_seconds IS NOT NULL THEN
            RAISE EXCEPTION
                'Count and quantity activities cannot use duration_seconds.';
        END IF;


    ELSIF v_tracking_mode = 'boolean' THEN

        IF NEW.duration_seconds IS NOT NULL
           OR NEW.quantity IS NOT NULL
           OR NEW.unit IS NOT NULL THEN

            RAISE EXCEPTION
                'Boolean activities cannot use duration, quantity or unit.';

        END IF;

    ELSE

        RAISE EXCEPTION
            'Unsupported activity tracking mode: %',
            v_tracking_mode;

    END IF;


    -- Timer can only be used for duration-based activities
    IF NEW.source = 'timer' AND v_tracking_mode <> 'duration' THEN
        RAISE EXCEPTION
            'Timer source is only supported for duration-based activities.';
    END IF;


    RETURN NEW;

END;
$$;


ALTER FUNCTION public.validate_activity_record() OWNER TO postgres;

--
-- Name: validate_challenge_message_sender(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.validate_challenge_message_sender() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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
$$;


ALTER FUNCTION public.validate_challenge_message_sender() OWNER TO postgres;

--
-- Name: validate_habit_goal_unit(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.validate_habit_goal_unit() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_tracking_mode VARCHAR(20);
BEGIN
    SELECT at.tracking_mode
    INTO v_tracking_mode
    FROM public.habits h
    JOIN public.activity_types at
        ON at.id = h.activity_type_id
    WHERE h.id = NEW.habit_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Habit % does not exist or has no valid activity type.',
            NEW.habit_id;
    END IF;

    -- برای فعالیت Boolean واحد باید NULL باشد
    IF v_tracking_mode = 'boolean' THEN

        IF NEW.unit IS NOT NULL THEN
            RAISE EXCEPTION
                'Boolean activities must not have a unit.';
        END IF;

    -- برای سایر انواع فعالیت، واحد اجباری است
    ELSE

        IF NEW.unit IS NULL OR BTRIM(NEW.unit) = '' THEN
            RAISE EXCEPTION
                'A unit is required for non-boolean activities.';
        END IF;

    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION public.validate_habit_goal_unit() OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: achievement_badges; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.achievement_badges (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code character varying(80) NOT NULL,
    title character varying(160) NOT NULL,
    description character varying(700) NOT NULL,
    category character varying(30) NOT NULL,
    tier character varying(20) NOT NULL,
    icon character varying(80) DEFAULT 'military_tech'::character varying NOT NULL,
    xp_reward integer DEFAULT 0 NOT NULL,
    criteria_type character varying(60) NOT NULL,
    criteria_target numeric(14,2) NOT NULL,
    criteria_config jsonb DEFAULT '{}'::jsonb NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_achievement_badges_category CHECK (((category)::text = ANY ((ARRAY['streak'::character varying, 'focus'::character varying, 'social'::character varying])::text[]))),
    CONSTRAINT ck_achievement_badges_config_object CHECK ((jsonb_typeof(criteria_config) = 'object'::text)),
    CONSTRAINT ck_achievement_badges_target CHECK ((criteria_target > (0)::numeric)),
    CONSTRAINT ck_achievement_badges_tier CHECK (((tier)::text = ANY ((ARRAY['bronze'::character varying, 'silver'::character varying, 'gold'::character varying, 'legendary'::character varying])::text[]))),
    CONSTRAINT ck_achievement_badges_xp CHECK ((xp_reward >= 0))
);


ALTER TABLE public.achievement_badges OWNER TO postgres;

--
-- Name: TABLE achievement_badges; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.achievement_badges IS 'Catalog of measurable LEVEL UP achievements and their XP rewards.';


--
-- Name: activity_breaks; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.activity_breaks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    activity_record_id uuid NOT NULL,
    start_at timestamp with time zone NOT NULL,
    end_at timestamp with time zone,
    duration_seconds integer,
    CONSTRAINT ck_activity_breaks_duration_consistency CHECK ((((end_at IS NULL) AND (duration_seconds IS NULL)) OR ((end_at IS NOT NULL) AND (duration_seconds IS NOT NULL) AND (duration_seconds >= 0)))),
    CONSTRAINT ck_activity_breaks_end_after_start CHECK (((end_at IS NULL) OR (end_at >= start_at)))
);


ALTER TABLE public.activity_breaks OWNER TO postgres;

--
-- Name: activity_categories; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.activity_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    icon character varying(100),
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_activity_categories_icon CHECK (((icon IS NULL) OR (btrim((icon)::text) <> ''::text))),
    CONSTRAINT chk_activity_categories_name CHECK ((btrim((name)::text) <> ''::text))
);


ALTER TABLE public.activity_categories OWNER TO postgres;

--
-- Name: TABLE activity_categories; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.activity_categories IS 'Stores the main activity categories of LEVEL UP';


--
-- Name: COLUMN activity_categories.icon; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_categories.icon IS 'Optional Material Symbols icon identifier';


--
-- Name: COLUMN activity_categories.is_active; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_categories.is_active IS 'Indicates whether the category is available for new activities';


--
-- Name: activity_records; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.activity_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    habit_id uuid,
    activity_type_id uuid NOT NULL,
    title character varying(150) NOT NULL,
    start_at timestamp with time zone,
    end_at timestamp with time zone,
    duration_seconds integer,
    quantity numeric(12,2),
    unit character varying(30),
    outcome character varying(20) DEFAULT 'neutral'::character varying NOT NULL,
    source character varying(20) DEFAULT 'manual'::character varying NOT NULL,
    status character varying(20) DEFAULT 'completed'::character varying NOT NULL,
    verification_status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    note text,
    local_date date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    verified_by uuid,
    verified_at timestamp with time zone,
    timer_target_seconds integer,
    timer_subject character varying(30),
    CONSTRAINT chk_activity_verification_timestamp CHECK ((((verification_status)::text = 'pending'::text) OR (verified_at IS NOT NULL))),
    CONSTRAINT ck_activity_records_duration CHECK (((duration_seconds IS NULL) OR (duration_seconds >= 0))),
    CONSTRAINT ck_activity_records_in_progress CHECK ((((status)::text <> 'in_progress'::text) OR (end_at IS NULL))),
    CONSTRAINT ck_activity_records_outcome CHECK (((outcome)::text = ANY ((ARRAY['success'::character varying, 'partial'::character varying, 'failure'::character varying, 'neutral'::character varying])::text[]))),
    CONSTRAINT ck_activity_records_quantity CHECK (((quantity IS NULL) OR (quantity >= (0)::numeric))),
    CONSTRAINT ck_activity_records_quantity_unit CHECK ((((quantity IS NULL) AND (unit IS NULL)) OR ((quantity IS NOT NULL) AND (unit IS NOT NULL)))),
    CONSTRAINT ck_activity_records_source CHECK (((source)::text = ANY ((ARRAY['manual'::character varying, 'timer'::character varying, 'imported'::character varying])::text[]))),
    CONSTRAINT ck_activity_records_status CHECK (((status)::text = ANY ((ARRAY['in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[]))),
    CONSTRAINT ck_activity_records_time_range CHECK (((end_at IS NULL) OR ((start_at IS NOT NULL) AND (end_at >= start_at)))),
    CONSTRAINT ck_activity_records_timer_end CHECK ((((source)::text <> 'timer'::text) OR ((status)::text <> 'completed'::text) OR (end_at IS NOT NULL))),
    CONSTRAINT ck_activity_records_timer_fields_source CHECK ((((source)::text = 'timer'::text) OR ((timer_target_seconds IS NULL) AND (timer_subject IS NULL)))),
    CONSTRAINT ck_activity_records_timer_start CHECK ((((source)::text <> 'timer'::text) OR (start_at IS NOT NULL))),
    CONSTRAINT ck_activity_records_timer_subject CHECK (((timer_subject IS NULL) OR ((timer_subject)::text = ANY ((ARRAY['study'::character varying, 'code'::character varying, 'reading'::character varying, 'language'::character varying, 'writing'::character varying])::text[])))),
    CONSTRAINT ck_activity_records_timer_target_seconds CHECK (((timer_target_seconds IS NULL) OR ((timer_target_seconds >= 60) AND (timer_target_seconds <= 10800)))),
    CONSTRAINT ck_activity_records_title CHECK ((btrim((title)::text) <> ''::text)),
    CONSTRAINT ck_activity_records_unit CHECK (((unit IS NULL) OR (btrim((unit)::text) <> ''::text))),
    CONSTRAINT ck_activity_records_verification CHECK (((verification_status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[])))
);


ALTER TABLE public.activity_records OWNER TO postgres;

--
-- Name: TABLE activity_records; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.activity_records IS 'Stores activities performed and recorded by users.';


--
-- Name: COLUMN activity_records.start_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.start_at IS 'Activity start timestamp. Stored as an absolute time using TIMESTAMPTZ.';


--
-- Name: COLUMN activity_records.end_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.end_at IS 'Activity end timestamp. Stored as an absolute time using TIMESTAMPTZ.';


--
-- Name: COLUMN activity_records.duration_seconds; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.duration_seconds IS 'Duration of the activity in seconds.';


--
-- Name: COLUMN activity_records.quantity; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.quantity IS 'Numeric amount of the recorded activity. Zero is allowed.';


--
-- Name: COLUMN activity_records.unit; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.unit IS 'Unit associated with the recorded quantity.';


--
-- Name: COLUMN activity_records.outcome; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.outcome IS 'Result of the activity: success, partial, failure or neutral.';


--
-- Name: COLUMN activity_records.source; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.source IS 'How the activity was recorded: manual, timer or imported.';


--
-- Name: COLUMN activity_records.status; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.status IS 'Activity state: in_progress, completed or cancelled.';


--
-- Name: COLUMN activity_records.verification_status; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.verification_status IS 'Verification state: pending, approved or rejected.';


--
-- Name: COLUMN activity_records.local_date; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.local_date IS 'Calendar date of the activity in the user timezone.';


--
-- Name: COLUMN activity_records.verified_by; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.verified_by IS 'User ID of the staff member who reviewed the activity.';


--
-- Name: COLUMN activity_records.verified_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.verified_at IS 'Timestamp when the activity was approved or rejected.';


--
-- Name: COLUMN activity_records.timer_target_seconds; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.timer_target_seconds IS 'Planned active focus duration in seconds. NULL for non-focus records.';


--
-- Name: COLUMN activity_records.timer_subject; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_records.timer_subject IS 'Focus timer subject key: study, code, reading, language or writing.';


--
-- Name: activity_types; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.activity_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    category_id uuid NOT NULL,
    name character varying(100) NOT NULL,
    tracking_mode character varying(20) NOT NULL,
    default_unit character varying(30),
    is_active boolean DEFAULT true NOT NULL,
    description text,
    CONSTRAINT chk_activity_types_default_unit CHECK (((((tracking_mode)::text = 'boolean'::text) AND (default_unit IS NULL)) OR (((tracking_mode)::text = ANY ((ARRAY['duration'::character varying, 'count'::character varying, 'quantity'::character varying])::text[])) AND (default_unit IS NOT NULL) AND (btrim((default_unit)::text) <> ''::text)))),
    CONSTRAINT chk_activity_types_name_not_empty CHECK ((btrim((name)::text) <> ''::text)),
    CONSTRAINT chk_activity_types_tracking_mode CHECK (((tracking_mode)::text = ANY ((ARRAY['duration'::character varying, 'count'::character varying, 'quantity'::character varying, 'boolean'::character varying])::text[])))
);


ALTER TABLE public.activity_types OWNER TO postgres;

--
-- Name: TABLE activity_types; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.activity_types IS 'Defines the types of activities available within each category.';


--
-- Name: COLUMN activity_types.tracking_mode; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_types.tracking_mode IS 'How the activity is tracked: duration, count, quantity, or boolean.';


--
-- Name: COLUMN activity_types.default_unit; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_types.default_unit IS 'Default measurement unit. NULL for boolean tracking mode.';


--
-- Name: COLUMN activity_types.is_active; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.activity_types.is_active IS 'Indicates whether this activity type is available for use.';


--
-- Name: challenge_messages; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.challenge_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    challenge_id uuid NOT NULL,
    sender_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT chk_challenge_messages_body CHECK ((char_length(btrim(body)) > 0)),
    CONSTRAINT chk_challenge_messages_deleted_at CHECK (((deleted_at IS NULL) OR (deleted_at >= created_at)))
);


ALTER TABLE public.challenge_messages OWNER TO postgres;

--
-- Name: challenge_participants; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.challenge_participants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    challenge_id uuid NOT NULL,
    user_id uuid NOT NULL,
    status character varying(20) NOT NULL,
    joined_at timestamp with time zone,
    completed_at timestamp with time zone,
    last_read_at timestamp with time zone,
    left_at timestamp with time zone,
    CONSTRAINT chk_challenge_participants_completed_at CHECK (((((status)::text = 'completed'::text) AND (completed_at IS NOT NULL)) OR (((status)::text <> 'completed'::text) AND (completed_at IS NULL)))),
    CONSTRAINT chk_challenge_participants_completion_order CHECK (((completed_at IS NULL) OR ((joined_at IS NOT NULL) AND (completed_at >= joined_at)))),
    CONSTRAINT chk_challenge_participants_joined_at CHECK (((((status)::text = 'invited'::text) AND (joined_at IS NULL)) OR (((status)::text <> 'invited'::text) AND (joined_at IS NOT NULL)))),
    CONSTRAINT chk_challenge_participants_status CHECK (((status)::text = ANY ((ARRAY['invited'::character varying, 'active'::character varying, 'left'::character varying, 'disqualified'::character varying, 'completed'::character varying])::text[])))
);


ALTER TABLE public.challenge_participants OWNER TO postgres;

--
-- Name: TABLE challenge_participants; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.challenge_participants IS 'Stores user participation records in individual challenges.';


--
-- Name: COLUMN challenge_participants.status; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenge_participants.status IS 'Participant status: invited, active, left, disqualified, completed.';


--
-- Name: COLUMN challenge_participants.joined_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenge_participants.joined_at IS 'Timestamp when the user accepted the invitation and joined the challenge.';


--
-- Name: COLUMN challenge_participants.completed_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenge_participants.completed_at IS 'Timestamp when the participant completed the challenge.';


--
-- Name: COLUMN challenge_participants.left_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenge_participants.left_at IS 'Timestamp when the participant left the challenge. NULL means the participant has not left.';


--
-- Name: challenges; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.challenges (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    creator_id uuid NOT NULL,
    category_id uuid NOT NULL,
    title character varying(200) NOT NULL,
    description text,
    visibility character varying(20) DEFAULT 'public'::character varying NOT NULL,
    competition_mode character varying(20) DEFAULT 'individual'::character varying NOT NULL,
    difficulty_level character varying(20) DEFAULT 'medium'::character varying NOT NULL,
    reward_xp integer DEFAULT 0 NOT NULL,
    start_at timestamp with time zone NOT NULL,
    end_at timestamp with time zone NOT NULL,
    join_deadline timestamp with time zone NOT NULL,
    max_participants integer,
    status character varying(20) DEFAULT 'draft'::character varying NOT NULL,
    scoring_version character varying(30) DEFAULT 'v1'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_challenges_competition_mode CHECK (((competition_mode)::text = 'individual'::text)),
    CONSTRAINT chk_challenges_dates CHECK (((end_at > start_at) AND (join_deadline <= start_at))),
    CONSTRAINT chk_challenges_difficulty CHECK (((difficulty_level)::text = ANY ((ARRAY['easy'::character varying, 'medium'::character varying, 'advanced'::character varying, 'challenging'::character varying])::text[]))),
    CONSTRAINT chk_challenges_max_participants CHECK (((max_participants IS NULL) OR (max_participants > 0))),
    CONSTRAINT chk_challenges_reward_xp CHECK ((reward_xp >= 0)),
    CONSTRAINT chk_challenges_scoring_version CHECK ((btrim((scoring_version)::text) <> ''::text)),
    CONSTRAINT chk_challenges_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'open'::character varying, 'active'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[]))),
    CONSTRAINT chk_challenges_title CHECK ((btrim((title)::text) <> ''::text)),
    CONSTRAINT chk_challenges_visibility CHECK (((visibility)::text = ANY ((ARRAY['public'::character varying, 'private'::character varying, 'invite_only'::character varying])::text[])))
);


ALTER TABLE public.challenges OWNER TO postgres;

--
-- Name: TABLE challenges; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.challenges IS 'Stores challenges created by users in LEVEL UP';


--
-- Name: COLUMN challenges.visibility; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenges.visibility IS 'Challenge visibility: public, private or invite_only';


--
-- Name: COLUMN challenges.competition_mode; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenges.competition_mode IS 'Competition format: individual or team';


--
-- Name: COLUMN challenges.difficulty_level; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenges.difficulty_level IS 'Challenge difficulty level';


--
-- Name: COLUMN challenges.reward_xp; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenges.reward_xp IS 'Experience points awarded for the challenge';


--
-- Name: COLUMN challenges.max_participants; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenges.max_participants IS 'Maximum participant capacity; NULL means unlimited';


--
-- Name: COLUMN challenges.scoring_version; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.challenges.scoring_version IS 'Version of the scoring algorithm used by the challenge';


--
-- Name: community_group_memberships; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.community_group_memberships (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role character varying(20) DEFAULT 'member'::character varying NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    invited_by_user_id uuid,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    responded_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_read_at timestamp with time zone,
    CONSTRAINT ck_community_membership_owner_active CHECK ((((role)::text <> 'owner'::text) OR ((status)::text = 'active'::text))),
    CONSTRAINT ck_community_membership_role CHECK (((role)::text = ANY ((ARRAY['owner'::character varying, 'admin'::character varying, 'member'::character varying])::text[]))),
    CONSTRAINT ck_community_membership_status CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'requested'::character varying, 'invited'::character varying, 'rejected'::character varying, 'left'::character varying])::text[])))
);


ALTER TABLE public.community_group_memberships OWNER TO postgres;

--
-- Name: TABLE community_group_memberships; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.community_group_memberships IS 'Stores active memberships, join requests and invitations for community groups.';


--
-- Name: community_group_messages; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.community_group_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    sender_id uuid NOT NULL,
    body character varying(2000) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_community_group_messages_body CHECK ((btrim((body)::text) <> ''::text))
);


ALTER TABLE public.community_group_messages OWNER TO postgres;

--
-- Name: TABLE community_group_messages; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.community_group_messages IS 'Persistent text messages sent by active members in LEVEL UP community groups.';


--
-- Name: COLUMN community_group_messages.deleted_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.community_group_messages.deleted_at IS 'Soft-delete timestamp; deleted messages are omitted from REST history.';


--
-- Name: community_groups; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.community_groups (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    creator_id uuid NOT NULL,
    name character varying(100) NOT NULL,
    description character varying(1000) DEFAULT ''::character varying NOT NULL,
    category character varying(20) DEFAULT 'other'::character varying NOT NULL,
    visibility character varying(20) DEFAULT 'public'::character varying NOT NULL,
    max_members integer,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_community_groups_category CHECK (((category)::text = ANY ((ARRAY['study'::character varying, 'fitness'::character varying, 'personal'::character varying, 'technology'::character varying, 'other'::character varying])::text[]))),
    CONSTRAINT ck_community_groups_max_members CHECK (((max_members IS NULL) OR ((max_members >= 2) AND (max_members <= 500)))),
    CONSTRAINT ck_community_groups_name CHECK ((btrim((name)::text) <> ''::text)),
    CONSTRAINT ck_community_groups_visibility CHECK (((visibility)::text = ANY ((ARRAY['public'::character varying, 'private'::character varying])::text[])))
);


ALTER TABLE public.community_groups OWNER TO postgres;

--
-- Name: TABLE community_groups; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.community_groups IS 'Stores user-created public and private community groups.';


--
-- Name: community_user_presence; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.community_user_presence (
    user_id uuid NOT NULL,
    last_seen_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.community_user_presence OWNER TO postgres;

--
-- Name: TABLE community_user_presence; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.community_user_presence IS 'Stores the most recent authenticated heartbeat for online presence indicators.';


--
-- Name: friendships; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.friendships (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_low_id uuid NOT NULL,
    user_high_id uuid NOT NULL,
    requested_by_id uuid NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    responded_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_friendships_order CHECK ((user_low_id < user_high_id)),
    CONSTRAINT ck_friendships_requester_pair CHECK (((requested_by_id = user_low_id) OR (requested_by_id = user_high_id))),
    CONSTRAINT ck_friendships_response_time CHECK (((responded_at IS NULL) OR (responded_at >= created_at))),
    CONSTRAINT ck_friendships_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'accepted'::character varying, 'rejected'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.friendships OWNER TO postgres;

--
-- Name: TABLE friendships; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.friendships IS 'Stores pending and accepted friend relationships between LEVEL UP users.';


--
-- Name: habit_goals; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.habit_goals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    habit_id uuid NOT NULL,
    period_type character varying(20) NOT NULL,
    target_value numeric(12,2) NOT NULL,
    unit character varying(30),
    valid_from date NOT NULL,
    valid_to date,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_habit_goals_period_type CHECK (((period_type)::text = ANY ((ARRAY['daily'::character varying, 'weekly'::character varying, 'monthly'::character varying])::text[]))),
    CONSTRAINT chk_habit_goals_target_value CHECK ((target_value >= (0)::numeric)),
    CONSTRAINT chk_habit_goals_unit CHECK (((unit IS NULL) OR (btrim((unit)::text) <> ''::text))),
    CONSTRAINT chk_habit_goals_valid_dates CHECK (((valid_to IS NULL) OR (valid_to >= valid_from)))
);


ALTER TABLE public.habit_goals OWNER TO postgres;

--
-- Name: TABLE habit_goals; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.habit_goals IS 'Stores versioned goals for habits across daily, weekly, and monthly periods.';


--
-- Name: COLUMN habit_goals.period_type; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_goals.period_type IS 'Goal period: daily, weekly, or monthly.';


--
-- Name: COLUMN habit_goals.target_value; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_goals.target_value IS 'Target amount for the selected period.';


--
-- Name: COLUMN habit_goals.unit; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_goals.unit IS 'Measurement unit. NULL for boolean activity types and required otherwise.';


--
-- Name: COLUMN habit_goals.valid_from; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_goals.valid_from IS 'Date from which this goal version becomes valid.';


--
-- Name: COLUMN habit_goals.valid_to; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_goals.valid_to IS 'Last valid date of this goal version. NULL means no scheduled end date.';


--
-- Name: COLUMN habit_goals.created_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_goals.created_at IS 'Timestamp when this goal version was created.';


--
-- Name: habit_reminders; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.habit_reminders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    habit_id uuid NOT NULL,
    remind_at time without time zone NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    channel character varying(20) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_habit_reminders_channel CHECK (((channel)::text = ANY ((ARRAY['push'::character varying, 'email'::character varying])::text[])))
);


ALTER TABLE public.habit_reminders OWNER TO postgres;

--
-- Name: TABLE habit_reminders; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.habit_reminders IS 'Stores scheduled reminders for user habits';


--
-- Name: COLUMN habit_reminders.remind_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_reminders.remind_at IS 'Local reminder time interpreted using the user profile timezone';


--
-- Name: COLUMN habit_reminders.is_active; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_reminders.is_active IS 'Indicates whether this reminder is enabled';


--
-- Name: COLUMN habit_reminders.channel; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_reminders.channel IS 'Notification channel: push or email';


--
-- Name: habit_schedules; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.habit_schedules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    habit_id uuid NOT NULL,
    weekday smallint NOT NULL,
    start_time time without time zone NOT NULL,
    end_time time without time zone,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT chk_habit_schedules_time CHECK (((end_time IS NULL) OR (end_time <> start_time))),
    CONSTRAINT chk_habit_schedules_weekday CHECK (((weekday >= 0) AND (weekday <= 6)))
);


ALTER TABLE public.habit_schedules OWNER TO postgres;

--
-- Name: TABLE habit_schedules; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.habit_schedules IS 'Weekly schedules defined for user habits';


--
-- Name: COLUMN habit_schedules.weekday; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_schedules.weekday IS 'Day of week: 0=Saturday, 1=Sunday, 2=Monday, 3=Tuesday, 4=Wednesday, 5=Thursday, 6=Friday';


--
-- Name: COLUMN habit_schedules.start_time; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_schedules.start_time IS 'Expected schedule start time in the user local timezone';


--
-- Name: COLUMN habit_schedules.end_time; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_schedules.end_time IS 'Expected schedule end time; NULL means no specific end time';


--
-- Name: COLUMN habit_schedules.is_active; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habit_schedules.is_active IS 'Indicates whether this schedule is currently active';


--
-- Name: habits; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.habits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    activity_type_id uuid NOT NULL,
    title character varying(150) NOT NULL,
    description text,
    goal_direction character varying(20) DEFAULT 'increase'::character varying NOT NULL,
    visibility character varying(20) DEFAULT 'private'::character varying NOT NULL,
    start_date date NOT NULL,
    end_date date,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_habits_date_range CHECK (((end_date IS NULL) OR (end_date >= start_date))),
    CONSTRAINT chk_habits_goal_direction CHECK (((goal_direction)::text = ANY ((ARRAY['increase'::character varying, 'decrease'::character varying, 'avoid'::character varying, 'maintain'::character varying])::text[]))),
    CONSTRAINT chk_habits_status CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'paused'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[]))),
    CONSTRAINT chk_habits_title_not_empty CHECK ((length(btrim((title)::text)) > 0)),
    CONSTRAINT chk_habits_visibility CHECK (((visibility)::text = ANY ((ARRAY['private'::character varying, 'friends'::character varying, 'public'::character varying])::text[])))
);


ALTER TABLE public.habits OWNER TO postgres;

--
-- Name: TABLE habits; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.habits IS 'Stores habits created by users.';


--
-- Name: COLUMN habits.activity_type_id; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habits.activity_type_id IS 'References the activity type associated with this habit.';


--
-- Name: COLUMN habits.goal_direction; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habits.goal_direction IS 'Defines whether the user wants to increase, decrease, avoid, or maintain an activity.';


--
-- Name: COLUMN habits.visibility; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habits.visibility IS 'Controls who can see this habit: private, friends, or public.';


--
-- Name: COLUMN habits.status; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.habits.status IS 'Current state of the habit: active, paused, completed, or cancelled.';


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    type character varying(50) NOT NULL,
    title character varying(200) NOT NULL,
    body text NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_notifications_body_not_empty CHECK ((btrim(body) <> ''::text)),
    CONSTRAINT chk_notifications_payload_object CHECK ((jsonb_typeof(payload) = 'object'::text)),
    CONSTRAINT chk_notifications_read_at CHECK (((read_at IS NULL) OR (read_at >= created_at))),
    CONSTRAINT chk_notifications_title_not_empty CHECK ((btrim((title)::text) <> ''::text)),
    CONSTRAINT chk_notifications_type_not_empty CHECK ((btrim((type)::text) <> ''::text))
);


ALTER TABLE public.notifications OWNER TO postgres;

--
-- Name: TABLE notifications; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.notifications IS 'Stores notifications received by users.';


--
-- Name: COLUMN notifications.payload; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.notifications.payload IS 'Additional notification data stored as a JSON object.';


--
-- Name: COLUMN notifications.read_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.notifications.read_at IS 'Timestamp indicating when the user read the notification.';


--
-- Name: social_post_comments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.social_post_comments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    post_id uuid NOT NULL,
    user_id uuid NOT NULL,
    parent_comment_id uuid,
    body character varying(500) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_social_comments_body CHECK ((btrim((body)::text) <> ''::text)),
    CONSTRAINT ck_social_comments_not_self_parent CHECK (((parent_comment_id IS NULL) OR (parent_comment_id <> id)))
);


ALTER TABLE public.social_post_comments OWNER TO postgres;

--
-- Name: TABLE social_post_comments; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.social_post_comments IS 'Stores comments and replies on social feed posts; deleted comments are soft-deleted.';


--
-- Name: social_post_reactions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.social_post_reactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    post_id uuid NOT NULL,
    user_id uuid NOT NULL,
    reaction_type character varying(20) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_social_reaction_type CHECK (((reaction_type)::text = ANY ((ARRAY['cheer'::character varying, 'inspiring'::character varying, 'fire'::character varying])::text[])))
);


ALTER TABLE public.social_post_reactions OWNER TO postgres;

--
-- Name: TABLE social_post_reactions; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.social_post_reactions IS 'Stores one current reaction per user and post (cheer, inspiring or fire).';


--
-- Name: social_posts; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.social_posts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    author_id uuid NOT NULL,
    content character varying(1000) NOT NULL,
    post_type character varying(20) DEFAULT 'progress'::character varying NOT NULL,
    visibility character varying(20) DEFAULT 'friends'::character varying NOT NULL,
    group_id uuid,
    context_tags text[] DEFAULT ARRAY[]::text[] NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    edited_at timestamp with time zone,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_social_posts_content CHECK ((btrim((content)::text) <> ''::text)),
    CONSTRAINT ck_social_posts_context_tags CHECK ((context_tags <@ ARRAY['goal'::text, 'challenge'::text, 'focus'::text])),
    CONSTRAINT ck_social_posts_group_visibility CHECK (((((visibility)::text = 'group'::text) AND (group_id IS NOT NULL)) OR (((visibility)::text <> 'group'::text) AND (group_id IS NULL)))),
    CONSTRAINT ck_social_posts_metadata_object CHECK ((jsonb_typeof(metadata) = 'object'::text)),
    CONSTRAINT ck_social_posts_type CHECK (((post_type)::text = ANY ((ARRAY['progress'::character varying, 'achievement'::character varying])::text[]))),
    CONSTRAINT ck_social_posts_visibility CHECK (((visibility)::text = ANY ((ARRAY['public'::character varying, 'friends'::character varying, 'private'::character varying, 'group'::character varying])::text[])))
);


ALTER TABLE public.social_posts OWNER TO postgres;

--
-- Name: TABLE social_posts; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.social_posts IS 'User-created progress and system-shared achievement posts for the LEVEL UP social feed.';


--
-- Name: streak_rescue_challenges; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.streak_rescue_challenges (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    trigger_date date NOT NULL,
    current_streak_at_trigger integer NOT NULL,
    target_habit_id uuid,
    title character varying(200) NOT NULL,
    description text NOT NULL,
    status character varying(20) DEFAULT 'offered'::character varying NOT NULL,
    reward_xp integer DEFAULT 15 NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    completed_activity_record_id uuid,
    accepted_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    protected_date date,
    strategy_code character varying(50),
    plan_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT chk_rescue_completion CHECK (((((status)::text = 'completed'::text) AND (completed_at IS NOT NULL) AND (completed_activity_record_id IS NOT NULL)) OR (((status)::text <> 'completed'::text) AND (completed_at IS NULL) AND (completed_activity_record_id IS NULL)))),
    CONSTRAINT chk_rescue_reward CHECK ((reward_xp >= 0)),
    CONSTRAINT chk_rescue_status CHECK (((status)::text = ANY ((ARRAY['offered'::character varying, 'accepted'::character varying, 'completed'::character varying, 'expired'::character varying, 'dismissed'::character varying])::text[]))),
    CONSTRAINT chk_rescue_streak CHECK ((current_streak_at_trigger > 0)),
    CONSTRAINT chk_streak_rescue_plan_data_object CHECK ((jsonb_typeof(plan_data) = 'object'::text)),
    CONSTRAINT chk_streak_rescue_protected_date CHECK (((protected_date IS NULL) OR (protected_date < trigger_date)))
);


ALTER TABLE public.streak_rescue_challenges OWNER TO postgres;

--
-- Name: TABLE streak_rescue_challenges; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.streak_rescue_challenges IS 'System-generated challenges intended to protect an active streak.';


--
-- Name: user_achievement_badges; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_achievement_badges (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    badge_id uuid NOT NULL,
    progress_value numeric(14,2) DEFAULT 0 NOT NULL,
    unlocked_at timestamp with time zone,
    is_featured boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_user_achievement_badges_progress CHECK ((progress_value >= (0)::numeric))
);


ALTER TABLE public.user_achievement_badges OWNER TO postgres;

--
-- Name: TABLE user_achievement_badges; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.user_achievement_badges IS 'Per-user achievement progress, unlock timestamps and featured profile badges.';


--
-- Name: user_interests; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_interests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    category_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.user_interests OWNER TO postgres;

--
-- Name: TABLE user_interests; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.user_interests IS 'Stores the activity categories selected as interests by each user.';


--
-- Name: COLUMN user_interests.user_id; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_interests.user_id IS 'The user who selected the category.';


--
-- Name: COLUMN user_interests.category_id; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_interests.category_id IS 'The activity category selected by the user.';


--
-- Name: COLUMN user_interests.created_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_interests.created_at IS 'The date and time when the user selected this interest.';


--
-- Name: user_preferences; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_preferences (
    user_id uuid NOT NULL,
    profile_visibility character varying(20) DEFAULT 'friends'::character varying NOT NULL,
    show_on_leaderboard boolean DEFAULT false NOT NULL,
    allow_friend_requests boolean DEFAULT true NOT NULL,
    show_activity boolean DEFAULT false NOT NULL,
    language character varying(10) DEFAULT 'fa'::character varying NOT NULL,
    theme character varying(10) DEFAULT 'light'::character varying NOT NULL,
    notifications_push_enabled boolean DEFAULT true NOT NULL,
    notifications_sms_enabled boolean DEFAULT false NOT NULL,
    weekly_email_report_enabled boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_user_preferences_language CHECK ((btrim((language)::text) <> ''::text)),
    CONSTRAINT ck_user_preferences_theme CHECK (((theme)::text = ANY ((ARRAY['light'::character varying, 'dark'::character varying, 'system'::character varying])::text[]))),
    CONSTRAINT ck_user_preferences_visibility CHECK (((profile_visibility)::text = ANY ((ARRAY['public'::character varying, 'friends'::character varying, 'private'::character varying])::text[])))
);


ALTER TABLE public.user_preferences OWNER TO postgres;

--
-- Name: TABLE user_preferences; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.user_preferences IS 'تنظیمات شخصی، حریم خصوصی و اعلان‌های هر کاربر';


--
-- Name: COLUMN user_preferences.profile_visibility; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_preferences.profile_visibility IS 'سطح دسترسی به پروفایل: public, friends, private';


--
-- Name: COLUMN user_preferences.show_on_leaderboard; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_preferences.show_on_leaderboard IS 'مشخص می‌کند کاربر در رتبه‌بندی نمایش داده شود یا خیر';


--
-- Name: COLUMN user_preferences.allow_friend_requests; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_preferences.allow_friend_requests IS 'مشخص می‌کند کاربر درخواست دوستی دریافت کند یا خیر';


--
-- Name: COLUMN user_preferences.show_activity; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_preferences.show_activity IS 'مشخص می‌کند فعالیت‌های کاربر برای دیگران قابل مشاهده باشد یا خیر';


--
-- Name: COLUMN user_preferences.theme; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_preferences.theme IS 'پوسته رابط کاربری: light, dark, system';


--
-- Name: user_profiles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_profiles (
    user_id uuid NOT NULL,
    display_name character varying(100),
    avatar_url character varying(500) NOT NULL,
    bio text,
    timezone character varying(100) DEFAULT 'UTC'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_user_profiles_avatar CHECK ((btrim((avatar_url)::text) <> ''::text)),
    CONSTRAINT chk_user_profiles_display_name CHECK (((display_name IS NULL) OR (btrim((display_name)::text) <> ''::text))),
    CONSTRAINT chk_user_profiles_timezone CHECK ((btrim((timezone)::text) <> ''::text))
);


ALTER TABLE public.user_profiles OWNER TO postgres;

--
-- Name: TABLE user_profiles; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.user_profiles IS 'Stores additional profile information for LEVEL UP users';


--
-- Name: COLUMN user_profiles.avatar_url; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_profiles.avatar_url IS 'Required profile image URL or storage path';


--
-- Name: COLUMN user_profiles.bio; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_profiles.bio IS 'Personal description of the user';


--
-- Name: COLUMN user_profiles.timezone; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_profiles.timezone IS 'User timezone identifier';


--
-- Name: user_streak_days; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_streak_days (
    user_id uuid NOT NULL,
    local_date date NOT NULL,
    qualifying_activity_count integer DEFAULT 1 NOT NULL,
    first_activity_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_activity_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_streak_activity_count CHECK ((qualifying_activity_count > 0)),
    CONSTRAINT chk_streak_activity_times CHECK ((last_activity_at >= first_activity_at))
);


ALTER TABLE public.user_streak_days OWNER TO postgres;

--
-- Name: TABLE user_streak_days; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.user_streak_days IS 'Stores each local calendar day with qualifying activity.';


--
-- Name: user_streaks; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_streaks (
    user_id uuid NOT NULL,
    current_streak integer DEFAULT 0 NOT NULL,
    longest_streak integer DEFAULT 0 NOT NULL,
    last_activity_date date,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_current_streak CHECK ((current_streak >= 0)),
    CONSTRAINT chk_longest_streak CHECK ((longest_streak >= current_streak))
);


ALTER TABLE public.user_streaks OWNER TO postgres;

--
-- Name: TABLE user_streaks; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.user_streaks IS 'Cached current and longest streak for every user.';


--
-- Name: user_xp_transactions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_xp_transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    amount integer NOT NULL,
    transaction_type character varying(30) NOT NULL,
    source_type character varying(30) NOT NULL,
    source_id uuid,
    description text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_user_xp_activity_source CHECK ((((transaction_type)::text <> 'activity_reward'::text) OR (((source_type)::text = 'activity_record'::text) AND (source_id IS NOT NULL) AND (amount > 0)))),
    CONSTRAINT chk_user_xp_adjustment_creator CHECK ((((transaction_type)::text <> 'adjustment'::text) OR (((source_type)::text = 'manual'::text) AND (created_by IS NOT NULL)))),
    CONSTRAINT chk_user_xp_amount CHECK ((amount <> 0)),
    CONSTRAINT chk_user_xp_badge_source CHECK ((((transaction_type)::text <> 'badge_reward'::text) OR (((source_type)::text = 'badge'::text) AND (source_id IS NOT NULL) AND (amount > 0)))),
    CONSTRAINT chk_user_xp_challenge_source CHECK ((((transaction_type)::text <> 'challenge_reward'::text) OR (((source_type)::text = 'challenge'::text) AND (source_id IS NOT NULL) AND (amount > 0)))),
    CONSTRAINT chk_user_xp_metadata CHECK ((jsonb_typeof(metadata) = 'object'::text)),
    CONSTRAINT chk_user_xp_source_type CHECK (((source_type)::text = ANY ((ARRAY['activity_record'::character varying, 'challenge'::character varying, 'badge'::character varying, 'manual'::character varying])::text[]))),
    CONSTRAINT chk_user_xp_transaction_type CHECK (((transaction_type)::text = ANY ((ARRAY['activity_reward'::character varying, 'challenge_reward'::character varying, 'badge_reward'::character varying, 'adjustment'::character varying])::text[])))
);


ALTER TABLE public.user_xp_transactions OWNER TO postgres;

--
-- Name: TABLE user_xp_transactions; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.user_xp_transactions IS 'Stores XP rewards and adjustments for each user.';


--
-- Name: COLUMN user_xp_transactions.amount; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_xp_transactions.amount IS 'Positive values grant XP; negative adjustment values subtract XP.';


--
-- Name: COLUMN user_xp_transactions.source_id; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_xp_transactions.source_id IS 'Identifier of the source object, such as an activity record or challenge.';


--
-- Name: COLUMN user_xp_transactions.metadata; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.user_xp_transactions.metadata IS 'Additional transaction information stored as a JSON object.';


--
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    username character varying(50) NOT NULL,
    email character varying(254),
    phone_number character varying(11),
    password character varying(128) NOT NULL,
    first_name character varying(150) DEFAULT ''::character varying NOT NULL,
    last_name character varying(150) DEFAULT ''::character varying NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    is_staff boolean DEFAULT false NOT NULL,
    is_superuser boolean DEFAULT false NOT NULL,
    date_joined timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_login timestamp with time zone,
    email_verified_at timestamp with time zone,
    phone_verified_at timestamp with time zone,
    terms_accepted_at timestamp with time zone,
    CONSTRAINT chk_users_contact_required CHECK (((email IS NOT NULL) AND (btrim((email)::text) <> ''::text) AND (phone_number IS NOT NULL) AND (btrim((phone_number)::text) <> ''::text))),
    CONSTRAINT chk_users_email_not_empty CHECK (((email IS NULL) OR (btrim((email)::text) <> ''::text))),
    CONSTRAINT chk_users_email_verification CHECK (((email_verified_at IS NULL) OR (email IS NOT NULL))),
    CONSTRAINT chk_users_phone_not_empty CHECK (((phone_number IS NULL) OR (btrim((phone_number)::text) <> ''::text))),
    CONSTRAINT chk_users_phone_verification CHECK (((phone_verified_at IS NULL) OR (phone_number IS NOT NULL))),
    CONSTRAINT chk_users_superuser_staff CHECK (((NOT is_superuser) OR is_staff)),
    CONSTRAINT chk_users_username_not_empty CHECK ((btrim((username)::text) <> ''::text))
);


ALTER TABLE public.users OWNER TO postgres;

--
-- Name: TABLE users; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.users IS 'Stores user account and authentication information for LEVEL UP';


--
-- Name: COLUMN users.id; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.users.id IS 'Unique UUID identifier of each user';


--
-- Name: COLUMN users.password; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.users.password IS 'Stores the hashed password generated by Django';


--
-- Name: COLUMN users.terms_accepted_at; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.users.terms_accepted_at IS 'Timestamp when the user accepted platform terms';


--
-- Name: websocket_auth_tickets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.websocket_auth_tickets (
    token_hash character(64) NOT NULL,
    user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    CONSTRAINT ck_websocket_ticket_consumed CHECK (((consumed_at IS NULL) OR (consumed_at >= created_at))),
    CONSTRAINT ck_websocket_ticket_expiry CHECK ((expires_at > created_at))
);


ALTER TABLE public.websocket_auth_tickets OWNER TO postgres;

--
-- Name: xp_levels; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.xp_levels (
    level_number smallint NOT NULL,
    name character varying(40) NOT NULL,
    min_xp integer NOT NULL,
    max_xp integer,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_xp_level_max CHECK (((max_xp IS NULL) OR (max_xp >= min_xp))),
    CONSTRAINT chk_xp_level_min CHECK ((min_xp >= 0)),
    CONSTRAINT chk_xp_level_number CHECK (((level_number >= 1) AND (level_number <= 6)))
);


ALTER TABLE public.xp_levels OWNER TO postgres;

--
-- Name: TABLE xp_levels; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.xp_levels IS 'Defines the six experience levels in LEVEL UP.';


--
-- Name: xp_reward_rules; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.xp_reward_rules (
    rule_code character varying(50) NOT NULL,
    xp_amount integer DEFAULT 0 NOT NULL,
    daily_xp_cap integer,
    is_active boolean DEFAULT true NOT NULL,
    description character varying(255) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_xp_daily_cap CHECK (((daily_xp_cap IS NULL) OR (daily_xp_cap >= 0))),
    CONSTRAINT chk_xp_reward_amount CHECK ((xp_amount >= 0))
);


ALTER TABLE public.xp_reward_rules OWNER TO postgres;

--
-- Name: TABLE xp_reward_rules; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.xp_reward_rules IS 'Configurable XP reward amounts and daily limits.';


--
-- Name: xp_transactions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.xp_transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    amount integer NOT NULL,
    transaction_type character varying(30) NOT NULL,
    source_id uuid,
    source_date date,
    description text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    rule_code character varying(50),
    status character varying(20) DEFAULT 'awarded'::character varying NOT NULL,
    activity_record_id uuid,
    streak_rescue_challenge_id uuid,
    CONSTRAINT chk_xp_achievement_reward CHECK ((((transaction_type)::text <> 'achievement_reward'::text) OR ((amount > 0) AND (source_id IS NOT NULL) AND (source_date IS NOT NULL) AND (created_by IS NULL) AND (rule_code IS NOT NULL)))),
    CONSTRAINT chk_xp_activity_reward CHECK ((((transaction_type)::text <> 'activity_reward'::text) OR ((amount > 0) AND (source_id IS NOT NULL) AND (source_date IS NOT NULL) AND (created_by IS NULL) AND (activity_record_id IS NOT NULL) AND (rule_code IS NOT NULL)))),
    CONSTRAINT chk_xp_admin_adjustment CHECK ((((transaction_type)::text <> 'admin_adjustment'::text) OR ((source_id IS NULL) AND (source_date IS NULL) AND (created_by IS NOT NULL)))),
    CONSTRAINT chk_xp_challenge_reward CHECK ((((transaction_type)::text <> 'challenge_reward'::text) OR ((amount > 0) AND (source_id IS NOT NULL) AND (source_date IS NULL) AND (created_by IS NULL)))),
    CONSTRAINT chk_xp_daily_goal_reward CHECK ((((transaction_type)::text <> 'daily_goal_reward'::text) OR ((amount = 1) AND (source_id IS NOT NULL) AND (source_date IS NOT NULL) AND (created_by IS NULL)))),
    CONSTRAINT chk_xp_streak_bonus CHECK ((((transaction_type)::text <> 'streak_bonus'::text) OR ((amount > 0) AND (source_id IS NULL) AND (source_date IS NOT NULL) AND (created_by IS NULL) AND (rule_code IS NOT NULL)))),
    CONSTRAINT chk_xp_streak_rescue_reward CHECK ((((transaction_type)::text <> 'streak_rescue_reward'::text) OR ((amount > 0) AND (source_id IS NOT NULL) AND (source_date IS NOT NULL) AND (created_by IS NULL) AND (streak_rescue_challenge_id IS NOT NULL) AND (rule_code IS NOT NULL) AND (source_id = streak_rescue_challenge_id)))),
    CONSTRAINT chk_xp_transaction_amount CHECK ((amount <> 0)),
    CONSTRAINT chk_xp_transaction_metadata CHECK ((jsonb_typeof(metadata) = 'object'::text)),
    CONSTRAINT chk_xp_transaction_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'awarded'::character varying, 'cancelled'::character varying])::text[]))),
    CONSTRAINT chk_xp_transaction_type CHECK (((transaction_type)::text = ANY ((ARRAY['daily_goal_reward'::character varying, 'challenge_reward'::character varying, 'admin_adjustment'::character varying, 'activity_reward'::character varying, 'streak_bonus'::character varying, 'streak_rescue_reward'::character varying, 'achievement_reward'::character varying])::text[])))
);


ALTER TABLE public.xp_transactions OWNER TO postgres;

--
-- Name: TABLE xp_transactions; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.xp_transactions IS 'XP transaction ledger. Only awarded transactions contribute to total XP.';


--
-- Name: COLUMN xp_transactions.amount; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.xp_transactions.amount IS 'Positive XP reward or signed administrative adjustment.';


--
-- Name: COLUMN xp_transactions.source_id; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.xp_transactions.source_id IS 'For daily goals this is the habit UUID; for challenges this is the challenge UUID.';


--
-- Name: COLUMN xp_transactions.source_date; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.xp_transactions.source_date IS 'User local date for daily goal rewards.';


--
-- Data for Name: achievement_badges; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.achievement_badges (id, code, title, description, category, tier, icon, xp_reward, criteria_type, criteria_target, criteria_config, sort_order, is_active, created_at, updated_at) FROM stdin;
ef553290-0977-477f-a5fc-5eceeae1e602	streak_7	آتش استمرار (۷ روز پیاپی)	ثبت حداقل یک فعالیت معتبر در ۷ روز پیاپی.	streak	gold	local_fire_department	200	streak_days	7.00	{"metric": "longest_streak"}	10	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
683920f5-f273-4571-87ba-ecfa83f7044e	early_bird_3	جنگجوی سحرخیز (۵:۳۰ صبح)	ثبت فعالیت در سه روز متمایز از هفت روز اخیر، حداکثر تا ساعت ۰۵:۳۰ صبح به وقت محلی حساب.	streak	silver	wb_sunny	150	early_bird_days	3.00	{"window_days": 7, "before_local_time": "05:30"}	20	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
435f8b9f-76bc-4473-a810-2cd7fbdf9f4e	streak_30	غول استمرار ۳۰ روزه	ثبت فعالیت معتبر برای ۳۰ روز تقویمی پیاپی.	streak	legendary	whatshot	500	streak_days	30.00	{"metric": "longest_streak"}	30	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
9a6d5ca2-5c51-415a-b56c-165fb622b247	focus_20h	شکارچی زمان (۲۰ ساعت پومودورو)	تکمیل مجموع ۲۰ ساعت جلسه تمرکز با تایمر لِول‌آپ.	focus	gold	timer	250	focus_seconds	72000.00	{"unit": "seconds", "source": "timer"}	110	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
3b74e686-8107-4b14-85cb-91bd5623db0a	focus_100h	ماراتن تمرکز ۱۰۰ ساعته	ثبت ۱۰۰ ساعت جلسه تمرکز تکمیل‌شده با تایمر لِول‌آپ.	focus	legendary	psychology	750	focus_seconds	360000.00	{"unit": "seconds", "source": "timer"}	120	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
50b8afc6-4f6c-48fc-8107-8ff1de20c946	reading_500	کرم کتاب طلایی (مطالعه ۵۰۰ صفحه)	ثبت مجموع حداقل ۵۰۰ صفحه مطالعه در فعالیت‌های تکمیل‌شده.	focus	legendary	auto_stories	350	reading_pages	500.00	{"accepted_units": ["page", "pages", "صفحه", "ورق"]}	130	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
616c67a5-034d-47c0-89f4-6bc32866c7ca	meditation_7	استاد مینیمالیسم ذهن	ثبت ۷ جلسه تکمیل‌شده مدیتیشن یا مراقبه، هر جلسه حداقل ۱۰ دقیقه.	focus	silver	spa	180	meditation_sessions	7.00	{"minimum_duration_seconds": 600}	140	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
adf4e2a9-1846-4366-901e-49713660a03b	activity_50	پیشرو و پیوسته	ثبت ۵۰ فعالیت تکمیل‌شده و معتبر در لِول‌آپ.	focus	silver	task_alt	150	activity_count	50.00	{"status": "completed", "verification_status": "approved"}	150	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
ecb01a29-554e-4340-ba58-604ee9e0c2c3	challenge_first	اولین فتح گروهی	تکمیل موفقیت‌آمیز عضویت در اولین چالش.	social	bronze	flag	100	challenge_completions	1.00	{"participant_status": "completed"}	210	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
3a168620-8fc9-4290-aa4b-941f31047cc7	cheer_50	روحیه ورزشی (تشویق ۵۰ دوست)	ثبت ۵۰ واکنش تشویقی فعال به پست‌های دیگر کاربران.	social	bronze	favorite	100	cheer_reactions	50.00	{"reaction_type": "cheer", "exclude_own_posts": true}	220	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
24d6da52-688a-4529-85b4-903fb59fce35	challenge_leader_10	رهبر چالش گروهی	ساخت و میزبانی چالشی که دست‌کم ۱۰ شرکت‌کننده فعال یا تکمیل‌کننده داشته باشد.	social	gold	groups	400	challenge_leader_members	10.00	{"includes_creator": true, "participant_statuses": ["active", "completed"]}	230	t	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
\.


--
-- Data for Name: activity_breaks; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.activity_breaks (id, activity_record_id, start_at, end_at, duration_seconds) FROM stdin;
\.


--
-- Data for Name: activity_categories; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.activity_categories (id, name, description, icon, is_active, created_at) FROM stdin;
b5cd1fa6-fcbc-4ef2-bf10-5abdf1eb0fdf	درس و مطالعه	مطالعه، کتاب‌خوانی و فعالیت‌های آموزشی	menu_book	t	2026-12-05 15:10:01.68183+03:30
025b2614-7553-4482-a9b8-ff26f6aed076	یادگیری مهارت	یادگیری برنامه‌نویسی، زبان و مهارت‌های جدید	school	t	2026-12-05 15:10:01.68183+03:30
c8264b0b-7024-453e-bcb1-17854e0a47de	ورزش و فعالیت بدنی	ورزش، تمرین و فعالیت‌های جسمانی	fitness_center	t	2026-12-05 15:10:01.68183+03:30
36d5db37-cf48-411b-946c-98dc11ef6736	مدیریت زمان	برنامه‌ریزی و مدیریت بهتر زمان	schedule	t	2026-12-05 15:10:01.68183+03:30
9c53682f-dda7-4564-b5fe-f469bcfee6bb	کاهش استفاده غیرضروری از گوشی	مدیریت استفاده از تلفن همراه و کاهش زمان غیرضروری	phone_iphone	t	2026-12-05 15:10:01.68183+03:30
8355a83d-936b-473e-8d6c-5fa56db68941	رشد فردی	توسعه فردی و بهبود عادت‌های روزانه	self_improvement	t	2026-12-05 15:10:01.68183+03:30
\.


--
-- Data for Name: activity_records; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.activity_records (id, user_id, habit_id, activity_type_id, title, start_at, end_at, duration_seconds, quantity, unit, outcome, source, status, verification_status, note, local_date, created_at, verified_by, verified_at, timer_target_seconds, timer_subject) FROM stdin;
3e25978f-1d3e-4b0f-b106-4519863db103	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	پیاده‌روی روزانه	\N	\N	1800	\N	\N	success	manual	completed	pending	پیاده‌روی روزانه	2026-12-08	2026-12-08 17:36:20.579251+03:30	\N	\N	\N	\N
2eaee181-f797-4bc9-982b-58d63603a205	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	پیاده‌روی روزانه	\N	\N	1200	\N	\N	success	manual	completed	pending	\N	2026-12-08	2026-12-08 17:51:57.937222+03:30	\N	\N	\N	\N
7f2741d8-9122-4122-bb4e-ee04ca4b1356	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	پیاده‌روی روزانه	\N	\N	1200	\N	\N	success	manual	completed	pending	\N	2026-12-09	2026-12-09 20:50:23.299125+03:30	\N	\N	\N	\N
5f0a2944-ae57-46ee-82b3-d5132973e2b5	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	پیاده‌روی روزانه	\N	\N	600	\N	\N	success	manual	completed	pending	\N	2026-12-09	2026-12-09 21:04:37.196093+03:30	\N	\N	\N	\N
a3ecfaa3-6ebf-41ed-86a2-bc0c18a75708	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	پیاده‌روی روزانه	\N	\N	120	\N	\N	success	manual	completed	pending	\N	2026-12-10	2026-12-10 13:12:51.765637+03:30	\N	\N	\N	\N
7e6ec597-6d6c-4ecb-81de-800eea64a648	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	پیاده‌روی روزانه	\N	\N	1200	\N	\N	success	manual	completed	pending	\N	2026-12-10	2026-12-10 13:16:36.447809+03:30	\N	\N	\N	\N
ee1c5c3e-724a-4d18-8a71-974c0edc4868	af52ff56-8279-45e4-b08f-a2829144615c	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	e86596b8-bc75-4132-8bfb-454d772df7d8	شنا	\N	\N	\N	30.00	تکرار	success	manual	completed	pending	\N	2026-12-15	2026-12-15 16:26:24.337022+03:30	\N	\N	\N	\N
a5a00304-c771-4385-a7ae-5fddfd67da87	af52ff56-8279-45e4-b08f-a2829144615c	28da8b6e-1fe6-4037-baeb-9edef2f58431	29adab34-e923-496f-a379-6075c4e49d96	ورزش در خانه	\N	\N	1800	\N	\N	success	manual	completed	pending	\N	2026-12-15	2026-12-15 16:26:33.577556+03:30	\N	\N	\N	\N
8a5f2e41-9d6a-410a-b04f-5d155a0f7185	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	مطالعه روزانه	\N	\N	2700	\N	\N	success	manual	completed	pending	\N	2026-12-15	2026-12-15 16:26:42.386416+03:30	\N	\N	\N	\N
3ccf151e-8f10-4d92-aecf-260b5d96dacc	af52ff56-8279-45e4-b08f-a2829144615c	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	e86596b8-bc75-4132-8bfb-454d772df7d8	شنا	\N	\N	\N	30.00	تکرار	success	manual	completed	pending	\N	2026-12-15	2026-12-15 17:54:08.818883+03:30	\N	\N	\N	\N
4d07f862-e365-4ece-be9c-8c03e4e94416	af52ff56-8279-45e4-b08f-a2829144615c	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	e86596b8-bc75-4132-8bfb-454d772df7d8	شنا	\N	\N	\N	10.00	تکرار	neutral	manual	completed	pending	\N	2026-12-15	2026-12-15 17:54:54.309794+03:30	\N	\N	\N	\N
69ae2d30-8ff0-4976-aace-46d7c8600a86	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	مطالعه روزانه	\N	\N	18000	\N	\N	success	manual	completed	pending	\N	2026-12-16	2026-12-16 18:54:12.310844+03:30	\N	\N	\N	\N
4e135aee-cf7d-4391-9542-a82535c476c0	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	مطالعه روزانه	\N	\N	1200	\N	\N	success	manual	completed	pending	\N	2026-12-16	2026-12-16 18:59:21.809355+03:30	\N	\N	\N	\N
78808df2-1128-4729-9622-e19073b68c8f	af52ff56-8279-45e4-b08f-a2829144615c	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	e86596b8-bc75-4132-8bfb-454d772df7d8	شنا	\N	\N	\N	120.00	تکرار	success	manual	completed	pending	\N	2026-12-16	2026-12-16 19:04:51.953293+03:30	\N	\N	\N	\N
50537a45-562a-4006-8087-675712dac3fe	af52ff56-8279-45e4-b08f-a2829144615c	8c1bad72-218f-470f-b203-a557006ee2d9	3a812c40-1d8a-43a9-aa24-5e817316de37	ب	\N	\N	1800	\N	\N	success	manual	completed	pending	\N	2026-12-16	2026-12-16 20:20:04.717731+03:30	\N	\N	\N	\N
0f441d03-bc9e-4b20-ab47-acf29587db93	af52ff56-8279-45e4-b08f-a2829144615c	530c720a-d894-487a-8d58-89bfed901bbc	3a812c40-1d8a-43a9-aa24-5e817316de37	بلاتن	\N	\N	4680	\N	\N	success	manual	completed	pending	\N	2026-12-16	2026-12-16 20:20:39.892692+03:30	\N	\N	\N	\N
e82f1148-1338-42f6-8bfc-7a7405548de5	af52ff56-8279-45e4-b08f-a2829144615c	530c720a-d894-487a-8d58-89bfed901bbc	3a812c40-1d8a-43a9-aa24-5e817316de37	بلاتن	\N	\N	1200	\N	\N	success	manual	completed	pending	\N	2026-12-16	2026-12-16 20:20:55.424456+03:30	\N	\N	\N	\N
6505a365-0b8c-4496-9576-d980d408f02e	af52ff56-8279-45e4-b08f-a2829144615c	8c1bad72-218f-470f-b203-a557006ee2d9	3a812c40-1d8a-43a9-aa24-5e817316de37	ب	\N	\N	1200	\N	\N	success	manual	completed	pending	\N	2026-12-16	2026-12-16 20:21:00.00964+03:30	\N	\N	\N	\N
81ed9283-d101-4d82-89b0-4a303d292890	af52ff56-8279-45e4-b08f-a2829144615c	349e5ff7-a3f6-451e-87c9-4bd264445163	5c95d730-6824-4eca-975e-684c496c7d66	مطالعه روزانه	\N	\N	2700	\N	\N	success	manual	completed	pending	\N	2026-12-19	2026-12-19 10:55:22.202061+03:30	\N	\N	\N	\N
18e64f8f-30be-458b-80b8-0ba780342a7a	af52ff56-8279-45e4-b08f-a2829144615c	530c720a-d894-487a-8d58-89bfed901bbc	3a812c40-1d8a-43a9-aa24-5e817316de37	بلاتن	\N	\N	3600	\N	\N	success	manual	completed	pending	\N	2026-12-19	2026-12-19 11:15:09.391038+03:30	\N	\N	\N	\N
0f65aa57-d508-4d6b-a19e-6898a851acfb	af52ff56-8279-45e4-b08f-a2829144615c	8c1bad72-218f-470f-b203-a557006ee2d9	3a812c40-1d8a-43a9-aa24-5e817316de37	ب	\N	\N	3000	\N	\N	success	manual	completed	pending	\N	2026-12-19	2026-12-19 11:15:35.585747+03:30	\N	\N	\N	\N
c4436432-4a9f-4cf8-bdec-edc8c3fd077c	af52ff56-8279-45e4-b08f-a2829144615c	8c1bad72-218f-470f-b203-a557006ee2d9	3a812c40-1d8a-43a9-aa24-5e817316de37	ب	\N	\N	60	\N	\N	success	manual	completed	pending	\N	2026-12-19	2026-12-19 11:24:58.342726+03:30	\N	\N	\N	\N
9ed9641c-1d02-4424-b4ac-8a3d329b7001	af52ff56-8279-45e4-b08f-a2829144615c	db521f29-24ac-42db-bcbf-93a2692631a3	295ddc1d-f3c3-47bd-b8ab-c7309b8c7b92	گوشی	\N	\N	3000	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 09:34:04.638883+03:30	\N	\N	\N	\N
2b1e8c12-c726-4da2-8f08-ff40e13b2c19	af52ff56-8279-45e4-b08f-a2829144615c	530c720a-d894-487a-8d58-89bfed901bbc	3a812c40-1d8a-43a9-aa24-5e817316de37	بلاتن	\N	\N	1800	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 10:00:12.179612+03:30	\N	\N	\N	\N
f265a020-62ac-4bdf-b4b3-9b08d6890145	af52ff56-8279-45e4-b08f-a2829144615c	530c720a-d894-487a-8d58-89bfed901bbc	3a812c40-1d8a-43a9-aa24-5e817316de37	بلاتن	\N	\N	1800	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 10:01:54.564235+03:30	\N	\N	\N	\N
95af5273-7372-4618-9267-df2dcb4dd294	af52ff56-8279-45e4-b08f-a2829144615c	db521f29-24ac-42db-bcbf-93a2692631a3	295ddc1d-f3c3-47bd-b8ab-c7309b8c7b92	گوشی	\N	\N	3000	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 10:10:05.900401+03:30	\N	\N	\N	\N
6bbb056a-7aa7-4ac8-a73a-c824da24c712	af52ff56-8279-45e4-b08f-a2829144615c	8c1bad72-218f-470f-b203-a557006ee2d9	3a812c40-1d8a-43a9-aa24-5e817316de37	ب	\N	\N	3000	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 10:10:49.133573+03:30	\N	\N	\N	\N
651b8a50-f4ba-4879-bb95-51526fa97f84	af52ff56-8279-45e4-b08f-a2829144615c	0e17c880-31c6-48c9-91c9-e1b45d688add	3a812c40-1d8a-43a9-aa24-5e817316de37	تست	\N	\N	600	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 10:17:38.615019+03:30	\N	\N	\N	\N
7e04b606-d190-4937-937d-5d452104a140	af52ff56-8279-45e4-b08f-a2829144615c	0e17c880-31c6-48c9-91c9-e1b45d688add	3a812c40-1d8a-43a9-aa24-5e817316de37	تست	\N	\N	600	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 10:19:48.250916+03:30	\N	\N	\N	\N
409b490a-4b14-479f-949d-b7aeb72c95a1	af52ff56-8279-45e4-b08f-a2829144615c	0e17c880-31c6-48c9-91c9-e1b45d688add	3a812c40-1d8a-43a9-aa24-5e817316de37	تست	\N	\N	600	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 10:20:05.243116+03:30	\N	\N	\N	\N
02aadf2b-ec6e-47d2-8c86-e9abc9453fd4	af52ff56-8279-45e4-b08f-a2829144615c	0e17c880-31c6-48c9-91c9-e1b45d688add	3a812c40-1d8a-43a9-aa24-5e817316de37	تست	\N	\N	4200	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 10:20:13.790803+03:30	\N	\N	\N	\N
43aced7c-a04b-4055-80e3-324404c373f2	65a1ed0b-bdfb-4785-95f9-acad093eaef9	63be6d7c-578a-4ea6-9b8b-93f74ee8b934	3a812c40-1d8a-43a9-aa24-5e817316de37	تست	\N	\N	1800	\N	\N	success	manual	completed	pending	\N	2026-12-20	2026-12-20 11:13:38.332503+03:30	\N	\N	\N	\N
c82f1fe2-e60d-4329-ba2c-3f2d63ef5d70	af52ff56-8279-45e4-b08f-a2829144615c	b3afdef1-a89e-40a3-96de-7fb1471f77ea	3a812c40-1d8a-43a9-aa24-5e817316de37	d	\N	\N	1200	\N	\N	success	manual	completed	approved	\N	2026-12-21	2026-12-21 08:19:58.286962+03:30	\N	2026-12-21 08:19:58.286962+03:30	\N	\N
\.


--
-- Data for Name: activity_types; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.activity_types (id, category_id, name, tracking_mode, default_unit, is_active, description) FROM stdin;
5c95d730-6824-4eca-975e-684c496c7d66	c8264b0b-7024-453e-bcb1-17854e0a47de	پیاده‌روی	duration	دقیقه	t	مدت زمان پیاده‌روی
b1d5442f-351a-440a-a77c-9bc4b02cb342	8355a83d-936b-473e-8d6c-5fa56db68941	تمرین شکرگزاری	boolean	\N	t	ثبت انجام تمرین شکرگزاری روزانه
f7f54412-bbb3-4587-bd86-73b06b3497cb	025b2614-7553-4482-a9b8-ff26f6aed076	مرور واژگان	count	واژه	t	تعداد واژگان مرورشده
e86596b8-bc75-4132-8bfb-454d772df7d8	c8264b0b-7024-453e-bcb1-17854e0a47de	شنا سوئدی	count	تکرار	t	تعداد تکرار حرکت شنا سوئدی
e8996c0a-6941-43fb-987c-cffcbc541bce	025b2614-7553-4482-a9b8-ff26f6aed076	تمرین مهارت	duration	دقیقه	t	مدت زمان تمرین یک مهارت جدید
525b6acc-2bd9-4dda-8688-08f0ce19f67b	c8264b0b-7024-453e-bcb1-17854e0a47de	دویدن	duration	دقیقه	t	مدت زمان دویدن
3624619d-a926-4580-be58-92a280244eb7	025b2614-7553-4482-a9b8-ff26f6aed076	یادگیری برنامه‌نویسی	duration	دقیقه	t	مدت زمان یادگیری و تمرین برنامه‌نویسی
d7147aab-64b9-433f-852a-1da9b9cf9300	8355a83d-936b-473e-8d6c-5fa56db68941	مطالعه توسعه فردی	duration	دقیقه	t	مدت زمان مطالعه محتوای توسعه فردی
3126da40-5dd9-4434-9c7f-a9d122280135	36d5db37-cf48-411b-946c-98dc11ef6736	تمرکز عمیق	duration	دقیقه	t	مدت زمان تمرکز بدون حواس‌پرتی
34480b4e-364f-4e79-972c-b3ce95107bfb	36d5db37-cf48-411b-946c-98dc11ef6736	برنامه‌ریزی روزانه	boolean	\N	t	ثبت انجام برنامه‌ریزی روزانه
52f22716-60cc-4367-a448-4bf3c7ce00c1	9c53682f-dda7-4564-b5fe-f469bcfee6bb	رعایت محدودیت استفاده از گوشی	boolean	\N	t	ثبت موفقیت در رعایت محدودیت استفاده از گوشی
881bfb77-79df-4932-bf35-3b5919ad04ce	b5cd1fa6-fcbc-4ef2-bf10-5abdf1eb0fdf	مطالعه صفحات کتاب	count	صفحه	t	تعداد صفحات مطالعه‌شده
3a812c40-1d8a-43a9-aa24-5e817316de37	b5cd1fa6-fcbc-4ef2-bf10-5abdf1eb0fdf	کتاب‌خوانی	duration	دقیقه	t	مدت زمان مطالعه کتاب
869f4760-ae22-4978-b8e8-ec8aee7c6eba	36d5db37-cf48-411b-946c-98dc11ef6736	انجام کارهای اولویت‌دار	count	کار	t	تعداد کارهای مهم و اولویت‌دار انجام‌شده
c63bf0be-79d5-44de-aebe-0bb9609f89c0	9c53682f-dda7-4564-b5fe-f469bcfee6bb	استفاده غیرضروری از گوشی	duration	دقیقه	t	مدت زمان استفاده غیرضروری از تلفن همراه
29adab34-e923-496f-a379-6075c4e49d96	c8264b0b-7024-453e-bcb1-17854e0a47de	تمرین ورزشی	duration	دقیقه	t	مدت زمان انجام تمرین ورزشی
5d3589d5-a498-4eaa-b1e2-99ea633afa0e	8355a83d-936b-473e-8d6c-5fa56db68941	نوشتن ژورنال	duration	دقیقه	t	مدت زمان ثبت افکار و اتفاقات روزانه
295ddc1d-f3c3-47bd-b8ab-c7309b8c7b92	9c53682f-dda7-4564-b5fe-f469bcfee6bb	استفاده از شبکه‌های اجتماعی	duration	دقیقه	t	مدت زمان استفاده از شبکه‌های اجتماعی
46e418f3-0791-44d9-9865-295b45376162	025b2614-7553-4482-a9b8-ff26f6aed076	یادگیری زبان	duration	دقیقه	t	مدت زمان یادگیری زبان خارجی
71aad17c-c5b5-491f-9246-638ddd0730cf	8355a83d-936b-473e-8d6c-5fa56db68941	مدیتیشن	duration	دقیقه	t	مدت زمان مدیتیشن و تمرین ذهن‌آگاهی
6336cfb2-dd98-4081-8a71-1f0945610f3c	b5cd1fa6-fcbc-4ef2-bf10-5abdf1eb0fdf	مطالعه درسی	duration	دقیقه	t	مدت زمان مطالعه دروس دانشگاهی یا آموزشی
\.


--
-- Data for Name: challenge_messages; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.challenge_messages (id, challenge_id, sender_id, body, created_at, updated_at, deleted_at) FROM stdin;
249e7a1b-3a8a-4522-a7d6-1bfc498bcf74	050ce12c-8d15-4c49-8659-eba61ee55b90	af52ff56-8279-45e4-b08f-a2829144615c	سلام دوستان! امروز فعالیت روزانه‌ام را با موفقیت تکمیل کردم. امیدوارم همه موفق باشید!	2026-12-21 08:10:58.475756+03:30	2026-12-21 08:12:27.23166+03:30	2026-12-21 08:12:27.23166+03:30
\.


--
-- Data for Name: challenge_participants; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.challenge_participants (id, challenge_id, user_id, status, joined_at, completed_at, last_read_at, left_at) FROM stdin;
f0dea364-1de9-429d-a4db-a41cccbc03fd	050ce12c-8d15-4c49-8659-eba61ee55b90	65a1ed0b-bdfb-4785-95f9-acad093eaef9	active	2026-12-20 11:00:52.291456+03:30	\N	\N	\N
9b40b894-cb54-4508-831e-041a478f8120	7c00ca78-bfdd-48b4-b95f-b1f734ea78bc	65a1ed0b-bdfb-4785-95f9-acad093eaef9	active	2026-12-20 11:47:33.623993+03:30	\N	\N	\N
7adc7a3a-8723-4816-b1c4-43507c5c83d8	7c00ca78-bfdd-48b4-b95f-b1f734ea78bc	af52ff56-8279-45e4-b08f-a2829144615c	active	2026-12-20 11:49:57.842703+03:30	\N	\N	\N
78fddc4d-0e31-4331-95d9-e16e8c8dba56	050ce12c-8d15-4c49-8659-eba61ee55b90	af52ff56-8279-45e4-b08f-a2829144615c	active	2026-12-20 10:37:17.307186+03:30	\N	2026-12-21 08:13:00.330975+03:30	\N
\.


--
-- Data for Name: challenges; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.challenges (id, creator_id, category_id, title, description, visibility, competition_mode, difficulty_level, reward_xp, start_at, end_at, join_deadline, max_participants, status, scoring_version, created_at) FROM stdin;
7c00ca78-bfdd-48b4-b95f-b1f734ea78bc	65a1ed0b-bdfb-4785-95f9-acad093eaef9	b5cd1fa6-fcbc-4ef2-bf10-5abdf1eb0fdf	Challenge Membership Test	Testing join, leave and rejoin	public	individual	easy	10	2026-12-22 12:00:00+03:30	2026-12-29 12:00:00+03:30	2026-12-21 12:00:00+03:30	10	open	v1	2026-12-20 11:47:33.623993+03:30
050ce12c-8d15-4c49-8659-eba61ee55b90	af52ff56-8279-45e4-b08f-a2829144615c	b5cd1fa6-fcbc-4ef2-bf10-5abdf1eb0fdf	چالش مطالعه هفت روزه	هر روز حداقل یک ساعت مطالعه داشته باشیم.	public	individual	medium	50	2026-12-19 11:03:36.942115+03:30	2026-12-26 11:03:36.942115+03:30	2026-12-18 11:03:36.942115+03:30	20	active	v1	2026-12-20 10:37:17.307186+03:30
\.


--
-- Data for Name: community_group_memberships; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.community_group_memberships (id, group_id, user_id, role, status, invited_by_user_id, created_at, responded_at, updated_at, last_read_at) FROM stdin;
a3f23208-b01d-4db6-8186-d23688f097fd	6d89902b-890b-4c9d-8180-0758ecf031fd	65a1ed0b-bdfb-4785-95f9-acad093eaef9	owner	active	\N	2026-12-21 08:53:44.412889+03:30	2026-12-21 08:53:44.412889+03:30	2026-12-21 08:53:44.412889+03:30	\N
e3c8b144-b91c-4b76-af04-97c39d0b4a80	6d89902b-890b-4c9d-8180-0758ecf031fd	af52ff56-8279-45e4-b08f-a2829144615c	member	active	\N	2026-12-21 08:59:56.748779+03:30	2026-12-21 08:59:56.748779+03:30	2026-12-21 08:59:56.748779+03:30	2026-12-21 09:35:17.994033+03:30
\.


--
-- Data for Name: community_group_messages; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.community_group_messages (id, group_id, sender_id, body, created_at, updated_at, deleted_at) FROM stdin;
e0437428-d834-4dac-a1cd-716f6bc34dd4	6d89902b-890b-4c9d-8180-0758ecf031fd	af52ff56-8279-45e4-b08f-a2829144615c	سلام دوستان! این اولین پیام گروه ماست.	2026-12-21 09:35:17.994033+03:30	2026-12-21 09:35:17.994033+03:30	\N
\.


--
-- Data for Name: community_groups; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.community_groups (id, creator_id, name, description, category, visibility, max_members, is_active, created_at, updated_at) FROM stdin;
6d89902b-890b-4c9d-8180-0758ecf031fd	65a1ed0b-bdfb-4785-95f9-acad093eaef9	گروه مطالعه روزانه	مطالعه و پیگیری هدف‌های روزانه	study	public	\N	t	2026-12-21 08:53:44.412889+03:30	2026-12-21 08:53:44.412889+03:30
\.


--
-- Data for Name: community_user_presence; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.community_user_presence (user_id, last_seen_at) FROM stdin;
\.


--
-- Data for Name: friendships; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.friendships (id, user_low_id, user_high_id, requested_by_id, status, created_at, responded_at, updated_at) FROM stdin;
d87a30af-f5f8-4492-8ee2-7aad303bc915	65a1ed0b-bdfb-4785-95f9-acad093eaef9	af52ff56-8279-45e4-b08f-a2829144615c	af52ff56-8279-45e4-b08f-a2829144615c	accepted	2026-12-21 08:52:25.124676+03:30	2026-12-21 08:58:33.993432+03:30	2026-12-21 08:58:33.993432+03:30
\.


--
-- Data for Name: habit_goals; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.habit_goals (id, habit_id, period_type, target_value, unit, valid_from, valid_to, created_at) FROM stdin;
9575cc53-10b9-4009-8205-0ba69c5febce	349e5ff7-a3f6-451e-87c9-4bd264445163	daily	30.00	دقیقه	2026-12-08	2026-12-14	2026-12-08 17:05:16.831992+03:30
89490e8e-89e7-4062-99e2-d0707a0374d8	349e5ff7-a3f6-451e-87c9-4bd264445163	daily	45.00	دقیقه	2026-12-15	\N	2026-12-15 14:51:20.691547+03:30
5581567b-4054-4f0e-85da-a01475ea97b6	349e5ff7-a3f6-451e-87c9-4bd264445163	weekly	210.00	دقیقه	2026-12-08	2026-12-14	2026-12-08 17:05:16.831992+03:30
83148387-e24b-4a5c-9bdf-65a231e494d0	349e5ff7-a3f6-451e-87c9-4bd264445163	weekly	300.00	دقیقه	2026-12-15	\N	2026-12-15 14:51:20.691547+03:30
4e6236c6-b4d9-4fde-94ef-577a059b37c6	28da8b6e-1fe6-4037-baeb-9edef2f58431	daily	30.00	دقیقه	2026-12-15	\N	2026-12-15 15:53:38.243675+03:30
05147fa3-edf9-48ae-88d6-92769784a23e	28da8b6e-1fe6-4037-baeb-9edef2f58431	weekly	150.00	دقیقه	2026-12-15	\N	2026-12-15 15:53:38.243675+03:30
82eab9b9-dfc7-4593-9f9d-073f08e20956	28da8b6e-1fe6-4037-baeb-9edef2f58431	monthly	500.00	دقیقه	2026-12-15	\N	2026-12-15 15:53:38.243675+03:30
70f1a23f-fdcb-435e-b477-520f7596892e	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	daily	100.00	تکرار	2026-12-15	\N	2026-12-15 16:22:05.612976+03:30
5f818352-2eec-43c7-b320-20d0c2483461	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	weekly	500.00	تکرار	2026-12-15	\N	2026-12-15 16:22:05.612976+03:30
6d0b4ccc-80e9-491e-b20a-9f6a0f5e5c47	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	monthly	3500.00	تکرار	2026-12-15	\N	2026-12-15 16:22:05.612976+03:30
104aa024-6b25-4ce1-b092-944540ff6a43	b5b9a87e-dd73-4184-a58f-ee1272edab78	daily	60.00	دقیقه	2026-12-16	\N	2026-12-16 19:12:25.402731+03:30
0918275d-8d17-4dd1-9a3c-1faea862ffb4	b5b9a87e-dd73-4184-a58f-ee1272edab78	weekly	180.00	دقیقه	2026-12-16	\N	2026-12-16 19:12:25.402731+03:30
77f10166-beed-4040-bae8-fe52e98c70d9	b5b9a87e-dd73-4184-a58f-ee1272edab78	monthly	720.00	دقیقه	2026-12-16	\N	2026-12-16 19:12:25.402731+03:30
eae4cdba-779a-4aae-87e8-6a22e74d6a0b	8c1bad72-218f-470f-b203-a557006ee2d9	daily	50.00	دقیقه	2026-12-16	\N	2026-12-16 19:34:24.158483+03:30
89f9c1c9-8848-4259-b66f-223db8c8f8d6	530c720a-d894-487a-8d58-89bfed901bbc	daily	60.00	دقیقه	2026-12-16	2026-12-19	2026-12-16 20:20:24.44597+03:30
0df24c51-2a79-4800-a15b-c05a6ffe879f	530c720a-d894-487a-8d58-89bfed901bbc	daily	60.00	دقیقه	2026-12-20	\N	2026-12-20 09:56:22.474786+03:30
44d31517-24b5-4b35-a173-708d78c9a75c	db521f29-24ac-42db-bcbf-93a2692631a3	daily	50.00	دقیقه	2026-12-20	\N	2026-12-20 09:32:53.985416+03:30
ff2113b3-87e4-459e-9fba-fe4c3e1f08c4	db521f29-24ac-42db-bcbf-93a2692631a3	weekly	350.00	دقیقه	2026-12-20	\N	2026-12-20 09:32:53.985416+03:30
47299fde-59fd-42b5-a220-2b4b6ba680b0	0e17c880-31c6-48c9-91c9-e1b45d688add	daily	100.00	دقیقه	2026-12-20	\N	2026-12-20 10:17:20.497643+03:30
b84ecfce-5141-47f5-ae53-f32842977157	a5f6c25c-178c-41bc-897c-216bd1bb847c	daily	30.00	دقیقه	2026-12-20	\N	2026-12-20 11:13:03.001171+03:30
b383b129-47b5-44e2-8ba5-f9e56d3c2cf8	63be6d7c-578a-4ea6-9b8b-93f74ee8b934	daily	30.00	دقیقه	2026-12-20	\N	2026-12-20 11:13:15.634254+03:30
90944a5c-d938-4487-aa7e-a9d58923a343	b3afdef1-a89e-40a3-96de-7fb1471f77ea	daily	23.00	دقیقه	2026-12-21	\N	2026-12-21 08:19:35.166562+03:30
\.


--
-- Data for Name: habit_reminders; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.habit_reminders (id, habit_id, remind_at, is_active, channel, created_at) FROM stdin;
11d965e3-c945-474c-b160-d44077fdc222	349e5ff7-a3f6-451e-87c9-4bd264445163	22:00:00	f	push	2026-12-15 14:58:51.747597+03:30
28b414d1-9c38-473b-8930-ff85fdf77788	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	08:00:00	t	email	2026-12-15 17:47:38.733374+03:30
5714b307-084b-4e03-b073-fcf2783e7e6d	530c720a-d894-487a-8d58-89bfed901bbc	00:01:00	t	push	2026-12-18 11:46:07.736675+03:30
\.


--
-- Data for Name: habit_schedules; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.habit_schedules (id, habit_id, weekday, start_time, end_time, is_active) FROM stdin;
847c31fd-99c0-4261-91c1-6924d16e0ca9	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	0	08:00:00	09:00:00	f
8409fe2f-d3bf-4a69-b867-605ec85b27aa	ca30cb47-3673-41ca-8007-c34d2ea0cbd2	4	20:00:00	21:00:00	t
37e102c3-19c8-4aae-b8f0-c57f83f2efcd	b5b9a87e-dd73-4184-a58f-ee1272edab78	0	20:00:00	21:00:00	t
2430771d-6810-4a3d-bcfd-cc4d6f87ce4b	b5b9a87e-dd73-4184-a58f-ee1272edab78	2	19:00:00	20:00:00	t
5a58337b-8208-40d9-915e-5154f8acb0a6	b5b9a87e-dd73-4184-a58f-ee1272edab78	4	20:00:00	21:00:00	t
d71db010-f1f8-45d3-9c85-ca15ffb79b91	b5b9a87e-dd73-4184-a58f-ee1272edab78	5	12:00:00	13:00:00	t
922894df-0164-49b6-8b95-b0165db3ed5e	28da8b6e-1fe6-4037-baeb-9edef2f58431	5	08:09:00	10:09:00	t
7be9d866-7d06-45da-9b0c-9e8b014c9610	349e5ff7-a3f6-451e-87c9-4bd264445163	0	10:00:00	11:30:00	t
f1d1866b-e84f-481b-bd51-b9f4f3a403d1	349e5ff7-a3f6-451e-87c9-4bd264445163	2	18:00:00	18:45:00	t
1478c6db-c146-4d31-8324-e4f6fb545614	349e5ff7-a3f6-451e-87c9-4bd264445163	4	20:00:00	\N	t
fb77d537-712f-42e5-8d54-8b3f238da311	530c720a-d894-487a-8d58-89bfed901bbc	0	11:00:00	13:00:00	t
dfc0028f-8ee3-4e15-9fac-f171e9505d26	530c720a-d894-487a-8d58-89bfed901bbc	6	11:00:00	12:00:00	t
0cc93182-294d-4d4b-8f7e-4dafd2324ac9	530c720a-d894-487a-8d58-89bfed901bbc	1	09:00:00	11:00:00	t
64054d29-8974-47ce-a16b-e87dfb0d8c49	8c1bad72-218f-470f-b203-a557006ee2d9	0	11:00:00	13:00:00	t
1d01cf3a-104b-45db-aa73-91e7fa23a3fa	8c1bad72-218f-470f-b203-a557006ee2d9	6	12:00:00	13:00:00	t
29392b76-dee8-4b4a-8849-6839c02c9e77	8c1bad72-218f-470f-b203-a557006ee2d9	1	10:00:00	12:00:00	t
bcd0057e-35b4-4973-8bfe-0591b8723d2c	db521f29-24ac-42db-bcbf-93a2692631a3	1	09:00:00	11:00:00	t
293357c2-374b-4365-844c-95649ddeb607	0e17c880-31c6-48c9-91c9-e1b45d688add	1	10:00:00	11:00:00	t
ef7e33bb-1f53-4a93-81b9-9a2827e194a8	63be6d7c-578a-4ea6-9b8b-93f74ee8b934	1	11:00:00	13:00:00	t
79f99890-739b-4fb3-88d1-e719f45a7c6c	b3afdef1-a89e-40a3-96de-7fb1471f77ea	2	06:00:00	13:00:00	t
\.


--
-- Data for Name: habits; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.habits (id, user_id, activity_type_id, title, description, goal_direction, visibility, start_date, end_date, status, created_at, updated_at) FROM stdin;
349e5ff7-a3f6-451e-87c9-4bd264445163	af52ff56-8279-45e4-b08f-a2829144615c	5c95d730-6824-4eca-975e-684c496c7d66	مطالعه روزانه	روزانه حداقل ۳۰ دقیقه مطالعه	increase	private	2026-12-08	\N	active	2026-12-08 17:05:16.831992+03:30	2026-12-16 20:05:58.353946+03:30
b5b9a87e-dd73-4184-a58f-ee1272edab78	af52ff56-8279-45e4-b08f-a2829144615c	3a812c40-1d8a-43a9-aa24-5e817316de37	کنکور ارشد	\N	increase	private	2026-12-16	\N	active	2026-12-16 19:12:25.402731+03:30	2026-12-16 20:06:12.912245+03:30
ca30cb47-3673-41ca-8007-c34d2ea0cbd2	af52ff56-8279-45e4-b08f-a2829144615c	e86596b8-bc75-4132-8bfb-454d772df7d8	شنا	روزنه شنا رفتن	increase	private	2026-12-15	\N	active	2026-12-15 16:22:05.612976+03:30	2026-12-16 20:06:27.08923+03:30
28da8b6e-1fe6-4037-baeb-9edef2f58431	af52ff56-8279-45e4-b08f-a2829144615c	29adab34-e923-496f-a379-6075c4e49d96	ورزش در خانه	تمرین در خانه	increase	private	2026-12-15	\N	active	2026-12-15 15:53:38.243675+03:30	2026-12-18 11:46:32.10162+03:30
8c1bad72-218f-470f-b203-a557006ee2d9	af52ff56-8279-45e4-b08f-a2829144615c	3a812c40-1d8a-43a9-aa24-5e817316de37	ب	\N	increase	private	2026-12-16	\N	active	2026-12-16 19:34:24.158483+03:30	2026-12-20 09:52:51.013014+03:30
530c720a-d894-487a-8d58-89bfed901bbc	af52ff56-8279-45e4-b08f-a2829144615c	3a812c40-1d8a-43a9-aa24-5e817316de37	بلاتن	\N	increase	private	2026-12-16	\N	active	2026-12-16 20:20:24.44597+03:30	2026-12-20 09:56:21.623244+03:30
db521f29-24ac-42db-bcbf-93a2692631a3	af52ff56-8279-45e4-b08f-a2829144615c	295ddc1d-f3c3-47bd-b8ab-c7309b8c7b92	گوشی	\N	decrease	private	2026-12-20	\N	active	2026-12-20 09:32:53.985416+03:30	2026-12-20 10:09:30.375423+03:30
0e17c880-31c6-48c9-91c9-e1b45d688add	af52ff56-8279-45e4-b08f-a2829144615c	3a812c40-1d8a-43a9-aa24-5e817316de37	تست	\N	increase	private	2026-12-20	\N	active	2026-12-20 10:17:20.497643+03:30	2026-12-20 10:17:20.497643+03:30
a5f6c25c-178c-41bc-897c-216bd1bb847c	65a1ed0b-bdfb-4785-95f9-acad093eaef9	3a812c40-1d8a-43a9-aa24-5e817316de37	چالش	\N	increase	private	2026-12-20	\N	active	2026-12-20 11:13:03.001171+03:30	2026-12-20 11:13:03.001171+03:30
63be6d7c-578a-4ea6-9b8b-93f74ee8b934	65a1ed0b-bdfb-4785-95f9-acad093eaef9	3a812c40-1d8a-43a9-aa24-5e817316de37	تست	\N	increase	private	2026-12-20	\N	active	2026-12-20 11:13:15.634254+03:30	2026-12-20 11:13:15.634254+03:30
b3afdef1-a89e-40a3-96de-7fb1471f77ea	af52ff56-8279-45e4-b08f-a2829144615c	3a812c40-1d8a-43a9-aa24-5e817316de37	d	\N	increase	private	2026-12-21	\N	active	2026-12-21 08:19:35.166562+03:30	2026-12-21 08:19:35.166562+03:30
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notifications (id, user_id, type, title, body, payload, read_at, created_at) FROM stdin;
5a6aa3a6-fff1-46a4-a0d5-1f284c4ad25c	65a1ed0b-bdfb-4785-95f9-acad093eaef9	friend_request	درخواست دوستی جدید	محمدهادی محمدی برای شما درخواست دوستی فرستاد.	{"user_id": "af52ff56-8279-45e4-b08f-a2829144615c", "friendship_id": "d87a30af-f5f8-4492-8ee2-7aad303bc915"}	\N	2026-12-21 08:52:25.124676+03:30
3a8a4ce2-82ad-478a-b4a0-ac793ad69ca6	af52ff56-8279-45e4-b08f-a2829144615c	friend_request_accepted	درخواست دوستی پذیرفته شد	Level Up Tester درخواست دوستی شما را پذیرفت.	{"user_id": "65a1ed0b-bdfb-4785-95f9-acad093eaef9", "friendship_id": "d87a30af-f5f8-4492-8ee2-7aad303bc915"}	\N	2026-12-21 08:58:33.993432+03:30
\.


--
-- Data for Name: social_post_comments; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.social_post_comments (id, post_id, user_id, parent_comment_id, body, created_at, updated_at, deleted_at) FROM stdin;
05a8bb7a-db5d-42d2-91c7-0ed0bccf8a01	7dbcf7a6-4d86-4b78-b42f-8a251706f84b	af52ff56-8279-45e4-b08f-a2829144615c	\N	آفرین، ادامه بده!	2026-12-21 10:11:49.564988+03:30	2026-12-21 10:11:49.564988+03:30	\N
\.


--
-- Data for Name: social_post_reactions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.social_post_reactions (id, post_id, user_id, reaction_type, created_at, updated_at) FROM stdin;
d48c8f03-7668-402d-9c1d-be85757cade8	7dbcf7a6-4d86-4b78-b42f-8a251706f84b	af52ff56-8279-45e4-b08f-a2829144615c	cheer	2026-12-21 10:11:26.553211+03:30	2026-12-21 10:11:26.553211+03:30
\.


--
-- Data for Name: social_posts; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.social_posts (id, author_id, content, post_type, visibility, group_id, context_tags, metadata, created_at, updated_at, edited_at, deleted_at) FROM stdin;
7dbcf7a6-4d86-4b78-b42f-8a251706f84b	af52ff56-8279-45e4-b08f-a2829144615c	امروز ۴۵ دقیقه روی هدفم تمرکز کردم.	progress	friends	\N	{goal,focus}	{}	2026-12-21 10:10:43.29321+03:30	2026-12-21 10:10:43.29321+03:30	\N	\N
\.


--
-- Data for Name: streak_rescue_challenges; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.streak_rescue_challenges (id, user_id, trigger_date, current_streak_at_trigger, target_habit_id, title, description, status, reward_xp, expires_at, completed_activity_record_id, accepted_at, completed_at, created_at, protected_date, strategy_code, plan_data) FROM stdin;
\.


--
-- Data for Name: user_achievement_badges; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_achievement_badges (id, user_id, badge_id, progress_value, unlocked_at, is_featured, created_at, updated_at) FROM stdin;
488ceea2-0909-4373-baa5-7a629d385a3a	af52ff56-8279-45e4-b08f-a2829144615c	ef553290-0977-477f-a5fc-5eceeae1e602	3.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
adb9da06-d647-4db7-8b5e-b01ad044be3b	af52ff56-8279-45e4-b08f-a2829144615c	683920f5-f273-4571-87ba-ecfa83f7044e	0.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
38b0a6fb-353c-4609-b881-526a00c84cca	af52ff56-8279-45e4-b08f-a2829144615c	435f8b9f-76bc-4473-a810-2cd7fbdf9f4e	3.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
62d81c09-f154-414f-b063-e60cd24cef90	af52ff56-8279-45e4-b08f-a2829144615c	9a6d5ca2-5c51-415a-b56c-165fb622b247	0.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
4834fff2-49ba-403a-8040-432b2377efa8	af52ff56-8279-45e4-b08f-a2829144615c	3b74e686-8107-4b14-85cb-91bd5623db0a	0.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
10e08438-2e63-4ba6-9a37-7de8efe00f7b	af52ff56-8279-45e4-b08f-a2829144615c	50b8afc6-4f6c-48fc-8107-8ff1de20c946	0.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
cbe8a99a-75d3-4942-baba-c567943325c0	af52ff56-8279-45e4-b08f-a2829144615c	616c67a5-034d-47c0-89f4-6bc32866c7ca	0.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
7bebdc53-3802-4174-beec-e12ba342c19f	af52ff56-8279-45e4-b08f-a2829144615c	adf4e2a9-1846-4366-901e-49713660a03b	1.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
71aaf08b-34d0-42e2-883a-f7456635b5c4	af52ff56-8279-45e4-b08f-a2829144615c	ecb01a29-554e-4340-ba58-604ee9e0c2c3	0.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
5ba458be-9dd1-4912-afa3-18513e1fa89c	af52ff56-8279-45e4-b08f-a2829144615c	3a168620-8fc9-4290-aa4b-941f31047cc7	0.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
5424b7e1-8a1f-473f-b284-0c0d97518739	af52ff56-8279-45e4-b08f-a2829144615c	24d6da52-688a-4529-85b4-903fb59fce35	2.00	\N	f	2026-12-21 10:27:01.908913+03:30	2026-12-21 10:27:45.748038+03:30
\.


--
-- Data for Name: user_interests; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_interests (id, user_id, category_id, created_at) FROM stdin;
61f90872-99bc-4cf5-8a9c-4b1073f74bdc	65a1ed0b-bdfb-4785-95f9-acad093eaef9	b5cd1fa6-fcbc-4ef2-bf10-5abdf1eb0fdf	2026-12-05 15:11:44.687912+03:30
6d2a0acf-2cce-43d1-89cf-f713f16ede4a	65a1ed0b-bdfb-4785-95f9-acad093eaef9	c8264b0b-7024-453e-bcb1-17854e0a47de	2026-12-05 15:11:44.687912+03:30
f994ac68-5d90-43dc-b554-b79e643f8881	65a1ed0b-bdfb-4785-95f9-acad093eaef9	025b2614-7553-4482-a9b8-ff26f6aed076	2026-12-05 15:11:44.687912+03:30
210e467d-6846-4a35-ad9f-7c02fb6ab5ad	af52ff56-8279-45e4-b08f-a2829144615c	025b2614-7553-4482-a9b8-ff26f6aed076	2026-12-10 13:18:23.777651+03:30
5d000353-3e7c-4010-86cd-087a1e0c3a89	af52ff56-8279-45e4-b08f-a2829144615c	9c53682f-dda7-4564-b5fe-f469bcfee6bb	2026-12-10 13:18:23.777651+03:30
e056f353-6146-44f9-8e92-37817b7872a1	af52ff56-8279-45e4-b08f-a2829144615c	b5cd1fa6-fcbc-4ef2-bf10-5abdf1eb0fdf	2026-12-10 13:18:23.777651+03:30
51343822-1726-460e-9e09-4ddf281fff48	af52ff56-8279-45e4-b08f-a2829144615c	36d5db37-cf48-411b-946c-98dc11ef6736	2026-12-10 13:18:23.777651+03:30
\.


--
-- Data for Name: user_preferences; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_preferences (user_id, profile_visibility, show_on_leaderboard, allow_friend_requests, show_activity, language, theme, notifications_push_enabled, notifications_sms_enabled, weekly_email_report_enabled, created_at, updated_at) FROM stdin;
bc330c7b-92a3-49c2-9c83-0e11807b9ae4	friends	f	t	f	fa	light	t	f	t	2026-12-02 17:29:12.826704+03:30	2026-12-02 17:29:12.826704+03:30
65a1ed0b-bdfb-4785-95f9-acad093eaef9	friends	t	t	f	fa	dark	f	f	t	2026-12-05 14:06:01.595557+03:30	2026-12-20 11:01:38.031591+03:30
af52ff56-8279-45e4-b08f-a2829144615c	public	t	t	t	fa	light	t	f	t	2026-12-06 14:22:10.27428+03:30	2026-12-21 08:15:19.841891+03:30
\.


--
-- Data for Name: user_profiles; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_profiles (user_id, display_name, avatar_url, bio, timezone, created_at, updated_at) FROM stdin;
bc330c7b-92a3-49c2-9c83-0e11807b9ae4	Test Profile	avatars/default-avatar.png	\N	UTC	2026-12-02 17:29:12.826704+03:30	2026-12-02 17:29:12.826704+03:30
65a1ed0b-bdfb-4785-95f9-acad093eaef9	Level Up Tester	avatars/default-avatar.png	I am testing my Level Up profile.	Asia/Tehran	2026-12-05 14:06:01.595557+03:30	2026-12-05 14:16:45.194262+03:30
af52ff56-8279-45e4-b08f-a2829144615c	محمدهادی محمدی	avatars/default-avatar.png	\N	Asia/Tehran	2026-12-06 14:22:10.27428+03:30	2026-12-17 12:56:40.624608+03:30
\.


--
-- Data for Name: user_streak_days; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_streak_days (user_id, local_date, qualifying_activity_count, first_activity_at, last_activity_at, created_at, updated_at) FROM stdin;
af52ff56-8279-45e4-b08f-a2829144615c	2026-12-19	1	2026-12-19 11:24:58.342726+03:30	2026-12-19 11:24:58.342726+03:30	2026-12-19 11:24:58.342726+03:30	2026-12-19 11:24:58.342726+03:30
af52ff56-8279-45e4-b08f-a2829144615c	2026-12-20	9	2026-12-20 09:34:04.638883+03:30	2026-12-20 10:20:13.790803+03:30	2026-12-20 09:34:04.638883+03:30	2026-12-20 10:20:13.790803+03:30
65a1ed0b-bdfb-4785-95f9-acad093eaef9	2026-12-20	1	2026-12-20 11:13:38.332503+03:30	2026-12-20 11:13:38.332503+03:30	2026-12-20 11:13:38.332503+03:30	2026-12-20 11:13:38.332503+03:30
af52ff56-8279-45e4-b08f-a2829144615c	2026-12-21	1	2026-12-21 08:19:58.286962+03:30	2026-12-21 08:19:58.286962+03:30	2026-12-21 08:19:58.286962+03:30	2026-12-21 08:19:58.286962+03:30
\.


--
-- Data for Name: user_streaks; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_streaks (user_id, current_streak, longest_streak, last_activity_date, updated_at) FROM stdin;
65a1ed0b-bdfb-4785-95f9-acad093eaef9	1	1	2026-12-20	2026-12-20 11:13:38.332503+03:30
af52ff56-8279-45e4-b08f-a2829144615c	3	3	2026-12-21	2026-12-21 08:19:58.286962+03:30
\.


--
-- Data for Name: user_xp_transactions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_xp_transactions (id, user_id, amount, transaction_type, source_type, source_id, description, metadata, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.users (id, username, email, phone_number, password, first_name, last_name, is_active, is_staff, is_superuser, date_joined, last_login, email_verified_at, phone_verified_at, terms_accepted_at) FROM stdin;
40b34566-6ef7-4d0d-bd1a-70940ff91fca	levelup_test	levelup.test@example.com	09120000000	pbkdf2_sha256$1000000$Emc5edzzuHEmXB0NvLylP5$N83o2izCGxf2BYnywsfz/BmPWRJ7RSFo2i9pSlwrvNI=	Test	User	t	f	f	2026-12-02 16:23:29.211086+03:30	2026-12-02 16:33:09.312778+03:30	\N	\N	\N
690404eb-a503-4b50-9cff-ab4ff02202f9	levelup_new	levelup.new@example.com	09121112222	pbkdf2_sha256$1000000$KCU8vcFtuPjlAyysgViUNY$D8oNvUBy7id2oEVQcf9cZOhSHOkL0YbmOxojNhLoi8w=	Test	User	t	f	f	2026-12-02 17:04:41.627393+03:30	2026-12-02 17:06:58.331409+03:30	\N	\N	\N
bc330c7b-92a3-49c2-9c83-0e11807b9ae4	levelup_profile_test	profile.test@example.com	09123334455	pbkdf2_sha256$1000000$HcSnkBU1NpDyEPrfiWq7xI$ClNZ2490bAJ3fb0O3Hnp3CVtZN+IKpVc74P/G2lbt60=	Test	Profile	t	f	f	2026-12-02 17:29:12.826704+03:30	\N	\N	\N	\N
65a1ed0b-bdfb-4785-95f9-acad093eaef9	levelup_api_test	levelup.api.test@example.com	09129998877	pbkdf2_sha256$1000000$E0hNUtcEcpZpibcTz6i9sm$rSUxks6giXti6wRnUtpU1zNUThNOYNp405+OJurtScE=	API	Tester	t	f	f	2026-12-05 14:06:01.595557+03:30	2026-12-21 08:52:52.045134+03:30	\N	\N	\N
af52ff56-8279-45e4-b08f-a2829144615c	hadi	hadi@gmail.ccom	09398807451	pbkdf2_sha256$1000000$47N576moAstNfNqmHzeRVR$elW5TaqYhC/uB18WQJZ3W04S0R2qR+qD5ER72KliL14=	محمدهادی	محمدی جرجافی	t	f	f	2026-12-06 14:22:10.27428+03:30	2026-12-21 10:28:53.325147+03:30	\N	\N	\N
\.


--
-- Data for Name: websocket_auth_tickets; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.websocket_auth_tickets (token_hash, user_id, created_at, expires_at, consumed_at) FROM stdin;
396ddc82775d4ee133197098f8c60e3872f6fdb9bc2ddfebefd50ba20f45a9f6	af52ff56-8279-45e4-b08f-a2829144615c	2026-12-21 09:23:37.682542+03:30	2026-12-21 09:24:37.682542+03:30	\N
\.


--
-- Data for Name: xp_levels; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.xp_levels (level_number, name, min_xp, max_xp, created_at) FROM stdin;
1	مبتدی	0	99	2026-12-16 19:58:58.429878+03:30
2	تازه‌کار	100	299	2026-12-16 19:58:58.429878+03:30
3	پیشرو	300	699	2026-12-16 19:58:58.429878+03:30
4	حرفه‌ای	700	1499	2026-12-16 19:58:58.429878+03:30
5	خبره	1500	2999	2026-12-16 19:58:58.429878+03:30
6	استاد	3000	\N	2026-12-16 19:58:58.429878+03:30
\.


--
-- Data for Name: xp_reward_rules; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.xp_reward_rules (rule_code, xp_amount, daily_xp_cap, is_active, description, created_at, updated_at) FROM stdin;
activity_completed	10	50	t	XP for an approved completed activity.	2026-12-17 13:30:44.706475+03:30	2026-12-17 13:30:44.706475+03:30
daily_streak_bonus	5	5	t	Bonus XP for maintaining a daily streak.	2026-12-17 13:30:44.706475+03:30	2026-12-17 13:30:44.706475+03:30
streak_rescue_completed	15	\N	t	Bonus XP for completing a streak rescue challenge.	2026-12-17 13:30:44.706475+03:30	2026-12-17 13:30:44.706475+03:30
achievement_unlocked	0	\N	t	ثبت پاداش XP برای باز شدن نشان دستاورد	2026-12-21 10:22:44.348707+03:30	2026-12-21 10:22:44.348707+03:30
\.


--
-- Data for Name: xp_transactions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.xp_transactions (id, user_id, amount, transaction_type, source_id, source_date, description, metadata, created_by, created_at, rule_code, status, activity_record_id, streak_rescue_challenge_id) FROM stdin;
f7d5d601-254e-4d79-ac11-62f64c672b78	af52ff56-8279-45e4-b08f-a2829144615c	1	daily_goal_reward	8c1bad72-218f-470f-b203-a557006ee2d9	2026-12-19	پاداش تکمیل هدف روزانه: ب	{"habit_id": "8c1bad72-218f-470f-b203-a557006ee2d9", "goal_type": "daily"}	\N	2026-12-19 11:15:35.585747+03:30	\N	awarded	\N	\N
779cb4c8-9460-4aee-8916-d1b74090b630	af52ff56-8279-45e4-b08f-a2829144615c	1	daily_goal_reward	db521f29-24ac-42db-bcbf-93a2692631a3	2026-12-20	پاداش تکمیل هدف روزانه: گوشی	{"habit_id": "db521f29-24ac-42db-bcbf-93a2692631a3", "goal_type": "daily"}	\N	2026-12-20 09:34:04.638883+03:30	\N	awarded	\N	\N
b82738f1-28cf-436a-bd90-8172bd915d86	af52ff56-8279-45e4-b08f-a2829144615c	5	streak_bonus	\N	2026-12-20	پاداش حفظ زنجیره فعالیت 2 روزه	{"awarded_xp": 5, "daily_xp_cap": 5, "streak_length": 2}	\N	2026-12-20 09:34:04.638883+03:30	daily_streak_bonus	awarded	\N	\N
fd57472d-606c-4e85-b36a-67113f29b393	af52ff56-8279-45e4-b08f-a2829144615c	10	activity_reward	2b1e8c12-c726-4da2-8f08-ff40e13b2c19	2026-12-20	پاداش فعالیت تأییدشده: بلاتن	{"awarded_xp": 10, "activity_id": "2b1e8c12-c726-4da2-8f08-ff40e13b2c19", "daily_xp_cap": 50, "requested_xp": 10}	\N	2026-12-20 10:00:12.179612+03:30	activity_completed	awarded	2b1e8c12-c726-4da2-8f08-ff40e13b2c19	\N
ae3bb972-beaf-42ec-bc8e-623007bb6ff8	af52ff56-8279-45e4-b08f-a2829144615c	10	activity_reward	f265a020-62ac-4bdf-b4b3-9b08d6890145	2026-12-20	پاداش فعالیت تأییدشده: بلاتن	{"awarded_xp": 10, "activity_id": "f265a020-62ac-4bdf-b4b3-9b08d6890145", "daily_xp_cap": 50, "requested_xp": 10}	\N	2026-12-20 10:01:54.564235+03:30	activity_completed	awarded	f265a020-62ac-4bdf-b4b3-9b08d6890145	\N
68ab391e-5209-4949-ba6a-f3faba12cf9e	af52ff56-8279-45e4-b08f-a2829144615c	1	daily_goal_reward	530c720a-d894-487a-8d58-89bfed901bbc	2026-12-20	پاداش تکمیل هدف روزانه: بلاتن	{"habit_id": "530c720a-d894-487a-8d58-89bfed901bbc", "goal_type": "daily"}	\N	2026-12-20 10:01:54.564235+03:30	\N	awarded	\N	\N
7444c906-e56b-4b2f-ab0e-90895cd3eb13	af52ff56-8279-45e4-b08f-a2829144615c	10	activity_reward	95af5273-7372-4618-9267-df2dcb4dd294	2026-12-20	پاداش فعالیت تأییدشده: گوشی	{"awarded_xp": 10, "activity_id": "95af5273-7372-4618-9267-df2dcb4dd294", "daily_xp_cap": 50, "requested_xp": 10}	\N	2026-12-20 10:10:05.900401+03:30	activity_completed	awarded	95af5273-7372-4618-9267-df2dcb4dd294	\N
b8437510-4657-4cab-95b2-5dccc5973523	af52ff56-8279-45e4-b08f-a2829144615c	10	activity_reward	6bbb056a-7aa7-4ac8-a73a-c824da24c712	2026-12-20	پاداش فعالیت تأییدشده: ب	{"awarded_xp": 10, "activity_id": "6bbb056a-7aa7-4ac8-a73a-c824da24c712", "daily_xp_cap": 50, "requested_xp": 10}	\N	2026-12-20 10:10:49.133573+03:30	activity_completed	awarded	6bbb056a-7aa7-4ac8-a73a-c824da24c712	\N
3ffbd809-7298-40b5-ab49-b106fb976d54	af52ff56-8279-45e4-b08f-a2829144615c	1	daily_goal_reward	8c1bad72-218f-470f-b203-a557006ee2d9	2026-12-20	پاداش تکمیل هدف روزانه: ب	{"habit_id": "8c1bad72-218f-470f-b203-a557006ee2d9", "goal_type": "daily"}	\N	2026-12-20 10:10:49.133573+03:30	\N	awarded	\N	\N
5c13d90d-794e-4ec2-910a-4877c652eddb	af52ff56-8279-45e4-b08f-a2829144615c	10	activity_reward	651b8a50-f4ba-4879-bb95-51526fa97f84	2026-12-20	پاداش فعالیت تأییدشده: تست	{"awarded_xp": 10, "activity_id": "651b8a50-f4ba-4879-bb95-51526fa97f84", "daily_xp_cap": 50, "requested_xp": 10}	\N	2026-12-20 10:17:38.615019+03:30	activity_completed	awarded	651b8a50-f4ba-4879-bb95-51526fa97f84	\N
514fc1ab-7b7c-45f3-a8e0-c6e5f49fa42a	af52ff56-8279-45e4-b08f-a2829144615c	1	daily_goal_reward	0e17c880-31c6-48c9-91c9-e1b45d688add	2026-12-20	پاداش تکمیل هدف روزانه: تست	{"habit_id": "0e17c880-31c6-48c9-91c9-e1b45d688add", "goal_type": "daily"}	\N	2026-12-20 10:20:13.790803+03:30	\N	awarded	\N	\N
01d23765-163e-45c0-84c6-2920b8aca81a	65a1ed0b-bdfb-4785-95f9-acad093eaef9	1	daily_goal_reward	63be6d7c-578a-4ea6-9b8b-93f74ee8b934	2026-12-20	پاداش تکمیل هدف روزانه: تست	{"habit_id": "63be6d7c-578a-4ea6-9b8b-93f74ee8b934", "goal_type": "daily"}	\N	2026-12-20 11:13:38.332503+03:30	\N	awarded	\N	\N
74adac45-153c-4277-b738-01346bba95a2	af52ff56-8279-45e4-b08f-a2829144615c	5	streak_bonus	\N	2026-12-21	پاداش حفظ زنجیره فعالیت 3 روزه	{"awarded_xp": 5, "daily_xp_cap": 5, "streak_length": 3}	\N	2026-12-21 08:19:58.286962+03:30	daily_streak_bonus	awarded	\N	\N
\.


--
-- Name: achievement_badges achievement_badges_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.achievement_badges
    ADD CONSTRAINT achievement_badges_code_key UNIQUE (code);


--
-- Name: achievement_badges achievement_badges_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.achievement_badges
    ADD CONSTRAINT achievement_badges_pkey PRIMARY KEY (id);


--
-- Name: activity_breaks activity_breaks_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_breaks
    ADD CONSTRAINT activity_breaks_pkey PRIMARY KEY (id);


--
-- Name: activity_categories activity_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_categories
    ADD CONSTRAINT activity_categories_pkey PRIMARY KEY (id);


--
-- Name: activity_records activity_records_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_records
    ADD CONSTRAINT activity_records_pkey PRIMARY KEY (id);


--
-- Name: activity_types activity_types_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_types
    ADD CONSTRAINT activity_types_pkey PRIMARY KEY (id);


--
-- Name: challenge_messages challenge_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenge_messages
    ADD CONSTRAINT challenge_messages_pkey PRIMARY KEY (id);


--
-- Name: challenge_participants challenge_participants_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenge_participants
    ADD CONSTRAINT challenge_participants_pkey PRIMARY KEY (id);


--
-- Name: challenges challenges_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenges
    ADD CONSTRAINT challenges_pkey PRIMARY KEY (id);


--
-- Name: community_group_memberships community_group_memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_group_memberships
    ADD CONSTRAINT community_group_memberships_pkey PRIMARY KEY (id);


--
-- Name: community_group_messages community_group_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_group_messages
    ADD CONSTRAINT community_group_messages_pkey PRIMARY KEY (id);


--
-- Name: community_groups community_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_groups
    ADD CONSTRAINT community_groups_pkey PRIMARY KEY (id);


--
-- Name: community_user_presence community_user_presence_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_user_presence
    ADD CONSTRAINT community_user_presence_pkey PRIMARY KEY (user_id);


--
-- Name: activity_breaks ex_activity_breaks_no_overlap; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_breaks
    ADD CONSTRAINT ex_activity_breaks_no_overlap EXCLUDE USING gist (activity_record_id WITH =, tstzrange(start_at, end_at, '[)'::text) WITH &&);


--
-- Name: habit_goals ex_habit_goals_no_overlap; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habit_goals
    ADD CONSTRAINT ex_habit_goals_no_overlap EXCLUDE USING gist (habit_id WITH =, period_type WITH =, daterange(valid_from, valid_to, '[]'::text) WITH &&);


--
-- Name: friendships friendships_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.friendships
    ADD CONSTRAINT friendships_pkey PRIMARY KEY (id);


--
-- Name: habit_goals habit_goals_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habit_goals
    ADD CONSTRAINT habit_goals_pkey PRIMARY KEY (id);


--
-- Name: habit_schedules habit_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habit_schedules
    ADD CONSTRAINT habit_schedules_pkey PRIMARY KEY (id);


--
-- Name: habits habits_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habits
    ADD CONSTRAINT habits_pkey PRIMARY KEY (id);


--
-- Name: habit_reminders pk_habit_reminders; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habit_reminders
    ADD CONSTRAINT pk_habit_reminders PRIMARY KEY (id);


--
-- Name: notifications pk_notifications; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT pk_notifications PRIMARY KEY (id);


--
-- Name: user_preferences pk_user_preferences; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_preferences
    ADD CONSTRAINT pk_user_preferences PRIMARY KEY (user_id);


--
-- Name: user_streak_days pk_user_streak_days; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_streak_days
    ADD CONSTRAINT pk_user_streak_days PRIMARY KEY (user_id, local_date);


--
-- Name: social_post_comments social_post_comments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_post_comments
    ADD CONSTRAINT social_post_comments_pkey PRIMARY KEY (id);


--
-- Name: social_post_reactions social_post_reactions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_post_reactions
    ADD CONSTRAINT social_post_reactions_pkey PRIMARY KEY (id);


--
-- Name: social_posts social_posts_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_posts
    ADD CONSTRAINT social_posts_pkey PRIMARY KEY (id);


--
-- Name: streak_rescue_challenges streak_rescue_challenges_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.streak_rescue_challenges
    ADD CONSTRAINT streak_rescue_challenges_pkey PRIMARY KEY (id);


--
-- Name: activity_categories uq_activity_categories_name; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_categories
    ADD CONSTRAINT uq_activity_categories_name UNIQUE (name);


--
-- Name: challenge_participants uq_challenge_participants_challenge_user; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenge_participants
    ADD CONSTRAINT uq_challenge_participants_challenge_user UNIQUE (challenge_id, user_id);


--
-- Name: community_group_memberships uq_community_group_user; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_group_memberships
    ADD CONSTRAINT uq_community_group_user UNIQUE (group_id, user_id);


--
-- Name: streak_rescue_challenges uq_rescue_challenge_user_date; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.streak_rescue_challenges
    ADD CONSTRAINT uq_rescue_challenge_user_date UNIQUE (user_id, trigger_date);


--
-- Name: social_post_reactions uq_social_reaction_user_post; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_post_reactions
    ADD CONSTRAINT uq_social_reaction_user_post UNIQUE (post_id, user_id);


--
-- Name: user_achievement_badges uq_user_achievement_badges_user_badge; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_achievement_badges
    ADD CONSTRAINT uq_user_achievement_badges_user_badge UNIQUE (user_id, badge_id);


--
-- Name: user_interests uq_user_interests_user_category; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_interests
    ADD CONSTRAINT uq_user_interests_user_category UNIQUE (user_id, category_id);


--
-- Name: users uq_users_username; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uq_users_username UNIQUE (username);


--
-- Name: user_achievement_badges user_achievement_badges_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_achievement_badges
    ADD CONSTRAINT user_achievement_badges_pkey PRIMARY KEY (id);


--
-- Name: user_interests user_interests_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_interests
    ADD CONSTRAINT user_interests_pkey PRIMARY KEY (id);


--
-- Name: user_profiles user_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_profiles
    ADD CONSTRAINT user_profiles_pkey PRIMARY KEY (user_id);


--
-- Name: user_streaks user_streaks_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_streaks
    ADD CONSTRAINT user_streaks_pkey PRIMARY KEY (user_id);


--
-- Name: user_xp_transactions user_xp_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_xp_transactions
    ADD CONSTRAINT user_xp_transactions_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: websocket_auth_tickets websocket_auth_tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.websocket_auth_tickets
    ADD CONSTRAINT websocket_auth_tickets_pkey PRIMARY KEY (token_hash);


--
-- Name: xp_levels xp_levels_min_xp_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_levels
    ADD CONSTRAINT xp_levels_min_xp_key UNIQUE (min_xp);


--
-- Name: xp_levels xp_levels_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_levels
    ADD CONSTRAINT xp_levels_name_key UNIQUE (name);


--
-- Name: xp_levels xp_levels_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_levels
    ADD CONSTRAINT xp_levels_pkey PRIMARY KEY (level_number);


--
-- Name: xp_reward_rules xp_reward_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_reward_rules
    ADD CONSTRAINT xp_reward_rules_pkey PRIMARY KEY (rule_code);


--
-- Name: xp_transactions xp_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_transactions
    ADD CONSTRAINT xp_transactions_pkey PRIMARY KEY (id);


--
-- Name: idx_achievement_badges_category_order; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_achievement_badges_category_order ON public.achievement_badges USING btree (category, sort_order, id) WHERE (is_active = true);


--
-- Name: idx_achievement_badges_tier_order; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_achievement_badges_tier_order ON public.achievement_badges USING btree (tier, sort_order, id) WHERE (is_active = true);


--
-- Name: idx_activity_records_activity_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_activity_records_activity_type ON public.activity_records USING btree (activity_type_id);


--
-- Name: idx_activity_records_habit_local_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_activity_records_habit_local_date ON public.activity_records USING btree (habit_id, local_date DESC) WHERE (habit_id IS NOT NULL);


--
-- Name: idx_activity_records_pending; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_activity_records_pending ON public.activity_records USING btree (created_at) WHERE ((verification_status)::text = 'pending'::text);


--
-- Name: idx_activity_records_timer_active_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_activity_records_timer_active_user ON public.activity_records USING btree (user_id, start_at DESC) WHERE (((source)::text = 'timer'::text) AND ((status)::text = 'in_progress'::text));


--
-- Name: idx_activity_records_timer_user_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_activity_records_timer_user_date ON public.activity_records USING btree (user_id, local_date DESC, end_at DESC) WHERE (((source)::text = 'timer'::text) AND ((status)::text = 'completed'::text));


--
-- Name: idx_activity_records_user_local_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_activity_records_user_local_date ON public.activity_records USING btree (user_id, local_date DESC);


--
-- Name: idx_activity_records_verification_queue; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_activity_records_verification_queue ON public.activity_records USING btree (verification_status, created_at DESC) WHERE ((verification_status)::text = 'pending'::text);


--
-- Name: idx_challenge_messages_challenge_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_challenge_messages_challenge_created ON public.challenge_messages USING btree (challenge_id, created_at DESC, id DESC);


--
-- Name: idx_challenge_participants_challenge_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_challenge_participants_challenge_status ON public.challenge_participants USING btree (challenge_id, status);


--
-- Name: idx_challenge_participants_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_challenge_participants_user_id ON public.challenge_participants USING btree (user_id);


--
-- Name: idx_challenges_category_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_challenges_category_status ON public.challenges USING btree (category_id, status);


--
-- Name: idx_challenges_creator_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_challenges_creator_id ON public.challenges USING btree (creator_id);


--
-- Name: idx_challenges_status_start; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_challenges_status_start ON public.challenges USING btree (status, start_at);


--
-- Name: idx_community_group_messages_history; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_community_group_messages_history ON public.community_group_messages USING btree (group_id, created_at DESC, id DESC) WHERE (deleted_at IS NULL);


--
-- Name: idx_community_group_messages_sender; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_community_group_messages_sender ON public.community_group_messages USING btree (sender_id, created_at DESC);


--
-- Name: idx_community_groups_creator_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_community_groups_creator_created ON public.community_groups USING btree (creator_id, created_at DESC);


--
-- Name: idx_community_groups_public_category_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_community_groups_public_category_created ON public.community_groups USING btree (category, created_at DESC) WHERE ((is_active = true) AND ((visibility)::text = 'public'::text));


--
-- Name: idx_community_memberships_group_status_role; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_community_memberships_group_status_role ON public.community_group_memberships USING btree (group_id, status, role);


--
-- Name: idx_community_memberships_invites; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_community_memberships_invites ON public.community_group_memberships USING btree (user_id, created_at DESC) WHERE ((status)::text = 'invited'::text);


--
-- Name: idx_community_memberships_user_status_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_community_memberships_user_status_created ON public.community_group_memberships USING btree (user_id, status, created_at DESC);


--
-- Name: idx_community_presence_last_seen; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_community_presence_last_seen ON public.community_user_presence USING btree (last_seen_at DESC);


--
-- Name: idx_friendships_high_status_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_friendships_high_status_created ON public.friendships USING btree (user_high_id, status, created_at DESC);


--
-- Name: idx_friendships_low_status_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_friendships_low_status_created ON public.friendships USING btree (user_low_id, status, created_at DESC);


--
-- Name: idx_habit_goals_habit_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_habit_goals_habit_id ON public.habit_goals USING btree (habit_id);


--
-- Name: idx_habit_reminders_habit_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_habit_reminders_habit_id ON public.habit_reminders USING btree (habit_id);


--
-- Name: idx_habit_schedules_habit_weekday; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_habit_schedules_habit_weekday ON public.habit_schedules USING btree (habit_id, weekday);


--
-- Name: idx_habits_activity_type_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_habits_activity_type_id ON public.habits USING btree (activity_type_id);


--
-- Name: idx_habits_user_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_habits_user_status ON public.habits USING btree (user_id, status);


--
-- Name: idx_notifications_unread; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_unread ON public.notifications USING btree (user_id, created_at DESC) WHERE (read_at IS NULL);


--
-- Name: idx_notifications_user_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_user_created ON public.notifications USING btree (user_id, created_at DESC);


--
-- Name: idx_rescue_challenges_user_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rescue_challenges_user_status ON public.streak_rescue_challenges USING btree (user_id, status, expires_at);


--
-- Name: idx_social_comments_post_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_social_comments_post_created ON public.social_post_comments USING btree (post_id, created_at, id) WHERE (deleted_at IS NULL);


--
-- Name: idx_social_comments_user_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_social_comments_user_created ON public.social_post_comments USING btree (user_id, created_at DESC) WHERE (deleted_at IS NULL);


--
-- Name: idx_social_posts_author_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_social_posts_author_created ON public.social_posts USING btree (author_id, created_at DESC, id DESC) WHERE (deleted_at IS NULL);


--
-- Name: idx_social_posts_context_tags; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_social_posts_context_tags ON public.social_posts USING gin (context_tags) WHERE (deleted_at IS NULL);


--
-- Name: idx_social_posts_group_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_social_posts_group_created ON public.social_posts USING btree (group_id, created_at DESC, id DESC) WHERE ((deleted_at IS NULL) AND ((visibility)::text = 'group'::text));


--
-- Name: idx_social_posts_type_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_social_posts_type_created ON public.social_posts USING btree (post_type, created_at DESC, id DESC) WHERE (deleted_at IS NULL);


--
-- Name: idx_social_posts_visibility_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_social_posts_visibility_created ON public.social_posts USING btree (visibility, created_at DESC, id DESC) WHERE (deleted_at IS NULL);


--
-- Name: idx_social_reactions_post_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_social_reactions_post_type ON public.social_post_reactions USING btree (post_id, reaction_type);


--
-- Name: idx_social_reactions_user_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_social_reactions_user_created ON public.social_post_reactions USING btree (user_id, created_at DESC);


--
-- Name: idx_streak_rescue_protected_days; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_streak_rescue_protected_days ON public.streak_rescue_challenges USING btree (user_id, protected_date) WHERE (((status)::text = 'completed'::text) AND (protected_date IS NOT NULL));


--
-- Name: idx_user_achievement_badges_featured; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_user_achievement_badges_featured ON public.user_achievement_badges USING btree (user_id, is_featured) WHERE ((is_featured = true) AND (unlocked_at IS NOT NULL));


--
-- Name: idx_user_achievement_badges_recent; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_user_achievement_badges_recent ON public.user_achievement_badges USING btree (user_id, unlocked_at DESC, id DESC) WHERE (unlocked_at IS NOT NULL);


--
-- Name: idx_user_interests_category_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_user_interests_category_id ON public.user_interests USING btree (category_id);


--
-- Name: idx_user_streak_days_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_user_streak_days_date ON public.user_streak_days USING btree (user_id, local_date DESC);


--
-- Name: idx_user_xp_transactions_source; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_user_xp_transactions_source ON public.user_xp_transactions USING btree (source_type, source_id) WHERE (source_id IS NOT NULL);


--
-- Name: idx_user_xp_transactions_user_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_user_xp_transactions_user_created ON public.user_xp_transactions USING btree (user_id, created_at DESC);


--
-- Name: idx_websocket_auth_tickets_expiry; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_websocket_auth_tickets_expiry ON public.websocket_auth_tickets USING btree (expires_at);


--
-- Name: idx_websocket_auth_tickets_user_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_websocket_auth_tickets_user_created ON public.websocket_auth_tickets USING btree (user_id, created_at DESC);


--
-- Name: idx_xp_transactions_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_xp_transactions_type ON public.xp_transactions USING btree (transaction_type, created_at DESC);


--
-- Name: idx_xp_transactions_user_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_xp_transactions_user_created ON public.xp_transactions USING btree (user_id, created_at DESC);


--
-- Name: idx_xp_transactions_user_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_xp_transactions_user_status ON public.xp_transactions USING btree (user_id, status, source_date DESC);


--
-- Name: uq_activity_types_category_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_activity_types_category_name ON public.activity_types USING btree (category_id, lower(btrim((name)::text)));


--
-- Name: uq_friendships_user_pair; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_friendships_user_pair ON public.friendships USING btree (user_low_id, user_high_id);


--
-- Name: uq_user_xp_reward_source; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_user_xp_reward_source ON public.user_xp_transactions USING btree (user_id, transaction_type, source_type, source_id) WHERE (((transaction_type)::text = ANY ((ARRAY['activity_reward'::character varying, 'challenge_reward'::character varying, 'badge_reward'::character varying])::text[])) AND (source_id IS NOT NULL));


--
-- Name: uq_users_email_ci; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_users_email_ci ON public.users USING btree (lower(btrim((email)::text))) WHERE (email IS NOT NULL);


--
-- Name: uq_users_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_users_phone ON public.users USING btree (phone_number) WHERE (phone_number IS NOT NULL);


--
-- Name: uq_users_username_ci; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_users_username_ci ON public.users USING btree (lower((username)::text));


--
-- Name: uq_xp_achievement_reward; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_xp_achievement_reward ON public.xp_transactions USING btree (user_id, source_id) WHERE (((transaction_type)::text = 'achievement_reward'::text) AND (source_id IS NOT NULL));


--
-- Name: uq_xp_activity_reward; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_xp_activity_reward ON public.xp_transactions USING btree (user_id, activity_record_id) WHERE ((transaction_type)::text = 'activity_reward'::text);


--
-- Name: uq_xp_challenge_reward; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_xp_challenge_reward ON public.xp_transactions USING btree (user_id, source_id) WHERE ((transaction_type)::text = 'challenge_reward'::text);


--
-- Name: uq_xp_daily_goal_reward; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_xp_daily_goal_reward ON public.xp_transactions USING btree (user_id, source_id, source_date) WHERE ((transaction_type)::text = 'daily_goal_reward'::text);


--
-- Name: uq_xp_streak_bonus; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_xp_streak_bonus ON public.xp_transactions USING btree (user_id, source_date) WHERE ((transaction_type)::text = 'streak_bonus'::text);


--
-- Name: uq_xp_streak_rescue_reward; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_xp_streak_rescue_reward ON public.xp_transactions USING btree (user_id, streak_rescue_challenge_id) WHERE ((transaction_type)::text = 'streak_rescue_reward'::text);


--
-- Name: activity_breaks trg_activity_breaks_duration; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_activity_breaks_duration BEFORE INSERT OR UPDATE ON public.activity_breaks FOR EACH ROW EXECUTE FUNCTION public.calculate_activity_break_duration();


--
-- Name: challenge_messages trg_challenge_messages_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_challenge_messages_updated_at BEFORE UPDATE ON public.challenge_messages FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: habit_goals trg_habit_goals_validate_unit; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_habit_goals_validate_unit BEFORE INSERT OR UPDATE OF habit_id, unit ON public.habit_goals FOR EACH ROW EXECUTE FUNCTION public.validate_habit_goal_unit();


--
-- Name: habits trg_habits_prevent_activity_type_change; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_habits_prevent_activity_type_change BEFORE UPDATE OF activity_type_id ON public.habits FOR EACH ROW EXECUTE FUNCTION public.prevent_habit_activity_type_change_with_goals();


--
-- Name: habits trg_habits_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_habits_updated_at BEFORE UPDATE ON public.habits FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: user_preferences trg_user_preferences_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_user_preferences_updated_at BEFORE UPDATE ON public.user_preferences FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: user_profiles trg_user_profiles_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_user_profiles_updated_at BEFORE UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: activity_records trg_validate_activity_record; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_validate_activity_record BEFORE INSERT OR UPDATE OF user_id, habit_id, activity_type_id, duration_seconds, quantity, unit, source ON public.activity_records FOR EACH ROW EXECUTE FUNCTION public.validate_activity_record();


--
-- Name: challenge_messages trg_validate_challenge_message_sender; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_validate_challenge_message_sender BEFORE INSERT OR UPDATE OF challenge_id, sender_id ON public.challenge_messages FOR EACH ROW EXECUTE FUNCTION public.validate_challenge_message_sender();


--
-- Name: activity_breaks fk_activity_breaks_activity_record; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_breaks
    ADD CONSTRAINT fk_activity_breaks_activity_record FOREIGN KEY (activity_record_id) REFERENCES public.activity_records(id) ON DELETE CASCADE;


--
-- Name: activity_records fk_activity_records_activity_type; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_records
    ADD CONSTRAINT fk_activity_records_activity_type FOREIGN KEY (activity_type_id) REFERENCES public.activity_types(id) ON DELETE RESTRICT;


--
-- Name: activity_records fk_activity_records_habit; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_records
    ADD CONSTRAINT fk_activity_records_habit FOREIGN KEY (habit_id) REFERENCES public.habits(id) ON DELETE CASCADE;


--
-- Name: activity_records fk_activity_records_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_records
    ADD CONSTRAINT fk_activity_records_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: activity_records fk_activity_records_verified_by; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_records
    ADD CONSTRAINT fk_activity_records_verified_by FOREIGN KEY (verified_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: activity_types fk_activity_types_category; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activity_types
    ADD CONSTRAINT fk_activity_types_category FOREIGN KEY (category_id) REFERENCES public.activity_categories(id) ON DELETE RESTRICT;


--
-- Name: challenge_messages fk_challenge_messages_challenge; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenge_messages
    ADD CONSTRAINT fk_challenge_messages_challenge FOREIGN KEY (challenge_id) REFERENCES public.challenges(id) ON DELETE CASCADE;


--
-- Name: challenge_messages fk_challenge_messages_sender; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenge_messages
    ADD CONSTRAINT fk_challenge_messages_sender FOREIGN KEY (sender_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: challenge_participants fk_challenge_participants_challenge; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenge_participants
    ADD CONSTRAINT fk_challenge_participants_challenge FOREIGN KEY (challenge_id) REFERENCES public.challenges(id) ON DELETE CASCADE;


--
-- Name: challenge_participants fk_challenge_participants_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenge_participants
    ADD CONSTRAINT fk_challenge_participants_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: challenges fk_challenges_category; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenges
    ADD CONSTRAINT fk_challenges_category FOREIGN KEY (category_id) REFERENCES public.activity_categories(id) ON DELETE RESTRICT;


--
-- Name: challenges fk_challenges_creator; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.challenges
    ADD CONSTRAINT fk_challenges_creator FOREIGN KEY (creator_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: community_group_messages fk_community_group_messages_group; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_group_messages
    ADD CONSTRAINT fk_community_group_messages_group FOREIGN KEY (group_id) REFERENCES public.community_groups(id) ON DELETE CASCADE;


--
-- Name: community_group_messages fk_community_group_messages_sender; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_group_messages
    ADD CONSTRAINT fk_community_group_messages_sender FOREIGN KEY (sender_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: community_groups fk_community_groups_creator; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_groups
    ADD CONSTRAINT fk_community_groups_creator FOREIGN KEY (creator_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: community_group_memberships fk_community_memberships_group; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_group_memberships
    ADD CONSTRAINT fk_community_memberships_group FOREIGN KEY (group_id) REFERENCES public.community_groups(id) ON DELETE CASCADE;


--
-- Name: community_group_memberships fk_community_memberships_inviter; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_group_memberships
    ADD CONSTRAINT fk_community_memberships_inviter FOREIGN KEY (invited_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: community_group_memberships fk_community_memberships_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_group_memberships
    ADD CONSTRAINT fk_community_memberships_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: community_user_presence fk_community_presence_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.community_user_presence
    ADD CONSTRAINT fk_community_presence_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: friendships fk_friendships_requested_by; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.friendships
    ADD CONSTRAINT fk_friendships_requested_by FOREIGN KEY (requested_by_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: friendships fk_friendships_user_high; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.friendships
    ADD CONSTRAINT fk_friendships_user_high FOREIGN KEY (user_high_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: friendships fk_friendships_user_low; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.friendships
    ADD CONSTRAINT fk_friendships_user_low FOREIGN KEY (user_low_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: habit_goals fk_habit_goals_habit; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habit_goals
    ADD CONSTRAINT fk_habit_goals_habit FOREIGN KEY (habit_id) REFERENCES public.habits(id) ON DELETE CASCADE;


--
-- Name: habit_reminders fk_habit_reminders_habit; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habit_reminders
    ADD CONSTRAINT fk_habit_reminders_habit FOREIGN KEY (habit_id) REFERENCES public.habits(id) ON DELETE CASCADE;


--
-- Name: habit_schedules fk_habit_schedules_habit; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habit_schedules
    ADD CONSTRAINT fk_habit_schedules_habit FOREIGN KEY (habit_id) REFERENCES public.habits(id) ON DELETE CASCADE;


--
-- Name: habits fk_habits_activity_type; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habits
    ADD CONSTRAINT fk_habits_activity_type FOREIGN KEY (activity_type_id) REFERENCES public.activity_types(id) ON DELETE RESTRICT;


--
-- Name: habits fk_habits_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.habits
    ADD CONSTRAINT fk_habits_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: notifications fk_notifications_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: streak_rescue_challenges fk_rescue_challenge_activity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.streak_rescue_challenges
    ADD CONSTRAINT fk_rescue_challenge_activity FOREIGN KEY (completed_activity_record_id) REFERENCES public.activity_records(id) ON DELETE RESTRICT;


--
-- Name: streak_rescue_challenges fk_rescue_challenge_habit; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.streak_rescue_challenges
    ADD CONSTRAINT fk_rescue_challenge_habit FOREIGN KEY (target_habit_id) REFERENCES public.habits(id) ON DELETE SET NULL;


--
-- Name: streak_rescue_challenges fk_rescue_challenge_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.streak_rescue_challenges
    ADD CONSTRAINT fk_rescue_challenge_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: social_post_comments fk_social_comments_parent; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_post_comments
    ADD CONSTRAINT fk_social_comments_parent FOREIGN KEY (parent_comment_id) REFERENCES public.social_post_comments(id) ON DELETE CASCADE;


--
-- Name: social_post_comments fk_social_comments_post; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_post_comments
    ADD CONSTRAINT fk_social_comments_post FOREIGN KEY (post_id) REFERENCES public.social_posts(id) ON DELETE CASCADE;


--
-- Name: social_post_comments fk_social_comments_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_post_comments
    ADD CONSTRAINT fk_social_comments_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: social_posts fk_social_posts_author; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_posts
    ADD CONSTRAINT fk_social_posts_author FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: social_posts fk_social_posts_group; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_posts
    ADD CONSTRAINT fk_social_posts_group FOREIGN KEY (group_id) REFERENCES public.community_groups(id) ON DELETE CASCADE;


--
-- Name: social_post_reactions fk_social_reactions_post; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_post_reactions
    ADD CONSTRAINT fk_social_reactions_post FOREIGN KEY (post_id) REFERENCES public.social_posts(id) ON DELETE CASCADE;


--
-- Name: social_post_reactions fk_social_reactions_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.social_post_reactions
    ADD CONSTRAINT fk_social_reactions_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_achievement_badges fk_user_achievement_badges_badge; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_achievement_badges
    ADD CONSTRAINT fk_user_achievement_badges_badge FOREIGN KEY (badge_id) REFERENCES public.achievement_badges(id) ON DELETE CASCADE;


--
-- Name: user_achievement_badges fk_user_achievement_badges_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_achievement_badges
    ADD CONSTRAINT fk_user_achievement_badges_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_interests fk_user_interests_category; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_interests
    ADD CONSTRAINT fk_user_interests_category FOREIGN KEY (category_id) REFERENCES public.activity_categories(id) ON DELETE CASCADE;


--
-- Name: user_interests fk_user_interests_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_interests
    ADD CONSTRAINT fk_user_interests_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_preferences fk_user_preferences_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_preferences
    ADD CONSTRAINT fk_user_preferences_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_profiles fk_user_profiles_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_profiles
    ADD CONSTRAINT fk_user_profiles_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_streak_days fk_user_streak_days_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_streak_days
    ADD CONSTRAINT fk_user_streak_days_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_streaks fk_user_streaks_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_streaks
    ADD CONSTRAINT fk_user_streaks_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_xp_transactions fk_user_xp_transactions_creator; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_xp_transactions
    ADD CONSTRAINT fk_user_xp_transactions_creator FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: user_xp_transactions fk_user_xp_transactions_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_xp_transactions
    ADD CONSTRAINT fk_user_xp_transactions_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: xp_transactions fk_xp_streak_rescue_challenge; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_transactions
    ADD CONSTRAINT fk_xp_streak_rescue_challenge FOREIGN KEY (streak_rescue_challenge_id) REFERENCES public.streak_rescue_challenges(id) ON DELETE RESTRICT;


--
-- Name: xp_transactions fk_xp_transactions_activity; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_transactions
    ADD CONSTRAINT fk_xp_transactions_activity FOREIGN KEY (activity_record_id) REFERENCES public.activity_records(id) ON DELETE RESTRICT;


--
-- Name: xp_transactions fk_xp_transactions_creator; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_transactions
    ADD CONSTRAINT fk_xp_transactions_creator FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: xp_transactions fk_xp_transactions_rule; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_transactions
    ADD CONSTRAINT fk_xp_transactions_rule FOREIGN KEY (rule_code) REFERENCES public.xp_reward_rules(rule_code) ON DELETE RESTRICT;


--
-- Name: xp_transactions fk_xp_transactions_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.xp_transactions
    ADD CONSTRAINT fk_xp_transactions_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict jBhR7Ut0WXE2mXjlw5PMpvKopBGm9T8rL830s2LNiNKVd56VrbhhtTfIP5XMeND

