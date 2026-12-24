from django.test import SimpleTestCase

from .services import _calculate_level_progress_from_levels


class CalculateLevelProgressTests(SimpleTestCase):
    LEVELS = [
        (1, "مبتدی", 0, 99),
        (2, "تازه‌کار", 100, 299),
        (3, "پیشرو", 300, 699),
        (4, "حرفه‌ای", 700, 1499),
        (5, "خبره", 1500, 2999),
        (6, "استاد", 3000, None),
    ]

    def calculate(self, total_xp):
        return _calculate_level_progress_from_levels(
            total_xp,
            self.LEVELS,
        )

    def test_zero_xp_is_level_one(self):
        result = self.calculate(0)

        self.assertEqual(result["level"], 1)
        self.assertEqual(result["name"], "مبتدی")
        self.assertEqual(result["xp_in_current_level"], 0)
        self.assertEqual(result["xp_required_for_next_level"], 100)
        self.assertEqual(result["xp_remaining_to_next_level"], 100)
        self.assertEqual(result["progress_percent"], 0)

    def test_last_xp_of_level_one(self):
        result = self.calculate(99)

        self.assertEqual(result["level"], 1)
        self.assertEqual(result["xp_in_current_level"], 99)
        self.assertEqual(result["xp_remaining_to_next_level"], 1)
        self.assertEqual(result["progress_percent"], 99)

    def test_boundary_starts_the_next_level(self):
        result = self.calculate(100)

        self.assertEqual(result["level"], 2)
        self.assertEqual(result["name"], "تازه‌کار")
        self.assertEqual(result["xp_in_current_level"], 0)
        self.assertEqual(result["xp_required_for_next_level"], 200)
        self.assertEqual(result["xp_remaining_to_next_level"], 200)
        self.assertEqual(result["progress_percent"], 0)

    def test_middle_level_progress(self):
        result = self.calculate(450)

        self.assertEqual(result["level"], 3)
        self.assertEqual(result["xp_in_current_level"], 150)
        self.assertEqual(result["xp_required_for_next_level"], 400)
        self.assertEqual(result["xp_remaining_to_next_level"], 250)
        self.assertEqual(result["progress_percent"], 37.5)

    def test_highest_level_has_no_next_level_threshold(self):
        result = self.calculate(3400)

        self.assertEqual(result["level"], 6)
        self.assertEqual(result["name"], "استاد")
        self.assertEqual(result["xp_in_current_level"], 400)
        self.assertIsNone(result["xp_required_for_next_level"])
        self.assertIsNone(result["xp_remaining_to_next_level"])
        self.assertEqual(result["progress_percent"], 100.0)
        self.assertTrue(result["is_max_level"])

    def test_negative_xp_is_treated_as_zero(self):
        result = self.calculate(-50)

        self.assertEqual(result["level"], 1)
        self.assertEqual(result["xp_in_current_level"], 0)

    def test_empty_level_configuration_is_rejected(self):
        with self.assertRaises(ValueError):
            _calculate_level_progress_from_levels(100, [])

    def test_non_contiguous_level_ranges_are_rejected(self):
        invalid_levels = [
            (1, "مبتدی", 0, 99),
            (2, "تازه‌کار", 101, None),
        ]

        with self.assertRaises(ValueError):
            _calculate_level_progress_from_levels(100, invalid_levels)


from datetime import date, timedelta
from unittest.mock import patch

from .rewards import _calculate_streak_values


class StreakCalculationTests(SimpleTestCase):
    def test_protected_day_can_bridge_a_single_gap(self):
        first_day = date(2026, 12, 1)
        effective_days = [
            first_day,
            first_day + timedelta(days=1),
            first_day + timedelta(days=2),  # Explicitly protected rescue day.
            first_day + timedelta(days=3),  # Real activity day after rescue.
        ]

        result = _calculate_streak_values(
            effective_days,
            first_day + timedelta(days=3),
        )

        self.assertEqual(result["current_streak"], 4)
        self.assertEqual(result["longest_streak"], 4)

    def test_a_gap_without_a_protected_day_breaks_the_current_streak(self):
        first_day = date(2026, 12, 1)
        effective_days = [
            first_day,
            first_day + timedelta(days=1),
            first_day + timedelta(days=3),
        ]

        result = _calculate_streak_values(
            effective_days,
            first_day + timedelta(days=3),
        )

        self.assertEqual(result["current_streak"], 1)
        self.assertEqual(result["longest_streak"], 2)

    def test_a_rescued_streak_is_not_current_after_multiple_new_missed_days(self):
        first_day = date(2026, 12, 1)
        effective_days = [
            first_day,
            first_day + timedelta(days=1),
            first_day + timedelta(days=2),
        ]

        result = _calculate_streak_values(
            effective_days,
            first_day + timedelta(days=5),
        )

        self.assertEqual(result["current_streak"], 0)
        self.assertEqual(result["longest_streak"], 3)

    def test_yesterday_activity_keeps_the_streak_alive_for_one_day(self):
        first_day = date(2026, 12, 1)
        effective_days = [
            first_day,
            first_day + timedelta(days=1),
            first_day + timedelta(days=2),
        ]

        result = _calculate_streak_values(
            effective_days,
            first_day + timedelta(days=3),
        )

        self.assertEqual(result["current_streak"], 3)
        self.assertEqual(result["longest_streak"], 3)


class GamificationSummaryStreakRefreshTests(SimpleTestCase):
    @patch("gamification.services.calculate_level_progress")
    @patch("gamification.services.connection.cursor")
    @patch("gamification.rewards.refresh_user_streak")
    def test_summary_refreshes_streak_before_returning_cached_values(
        self,
        refresh_streak,
        cursor_factory,
        calculate_level,
    ):
        user_id = "af52ff56-8279-45e4-b08f-a2829144615c"
        refreshed_streak = {
            "current_streak": 0,
            "longest_streak": 3,
            "last_activity_date": "2026-12-20",
        }
        refresh_streak.return_value = refreshed_streak

        cursor = cursor_factory.return_value.__enter__.return_value
        cursor.fetchone.return_value = (125,)
        calculate_level.return_value = {
            "level": 2,
            "name": "تازه‌کار",
            "xp_in_current_level": 25,
            "xp_required_for_next_level": 200,
            "xp_remaining_to_next_level": 175,
            "progress_percent": 12.5,
            "is_max_level": False,
        }

        from .services import get_gamification_summary

        result = get_gamification_summary(user_id)

        refresh_streak.assert_called_once_with(user_id)
        self.assertEqual(result["streak"]["current_streak"], 0)
        self.assertEqual(result["streak"]["longest_streak"], 3)
