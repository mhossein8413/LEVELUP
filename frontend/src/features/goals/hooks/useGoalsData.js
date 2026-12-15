import { useQuery } from "@tanstack/react-query";

import goalsService from "../../../services/goalsService";


export const GOALS_QUERY_KEYS = {
  habits: ["goals", "habits"],

  activityTypes: ["goals", "activity-types"],

  weeklyMatrix: ["goals", "weekly-matrix"],

  monthlyHeatmap: ["goals", "monthly-heatmap"],

  habitSchedule: ["goals", "habit-schedule"],

  habitReminders: ["goals", "habit-reminders"],

  habitActivityHistory: ["goals", "habit-activity-history"],
};


function extractArray(response, key) {
  const root = response?.data ?? response;

  if (Array.isArray(root)) {
    return root;
  }

  const direct =
    root?.[key] ??
    root?.data?.[key] ??
    root?.results ??
    root?.data;

  if (Array.isArray(direct)) {
    return direct;
  }

  return [];
}


function extractActivityTypes(response) {
  const root = response?.data ?? response;

  const found = new Map();

  function visit(node, inheritedCategory = null) {
    if (Array.isArray(node)) {
      node.forEach((item) =>
        visit(item, inheritedCategory)
      );

      return;
    }

    if (!node || typeof node !== "object") {
      return;
    }

    if (node.id && node.tracking_mode && node.name) {
      found.set(node.id, {
        ...node,
        category: node.category || inheritedCategory,
      });

      return;
    }

    const category =
      node.category ||
      (
        node.id && node.name
          ? {
              id: node.id,
              name: node.name,
              icon: node.icon,
            }
          : inheritedCategory
      );

    Object.entries(node).forEach(([key, value]) => {
      if (
        [
          "activity_types",
          "activities",
          "results",
          "data",
          "categories",
        ].includes(key)
      ) {
        visit(value, category);
      }
    });
  }

  visit(root);

  return [...found.values()];
}


/* =========================================
   Habits
========================================= */

export function useHabits() {
  return useQuery({
    queryKey: GOALS_QUERY_KEYS.habits,

    queryFn: async () => {
      const response = await goalsService.getHabits();

      return extractArray(response, "habits");
    },

    staleTime: 30 * 1000,

    retry: 1,
  });
}


/* =========================================
   Activity Types
========================================= */

export function useActivityTypes() {
  return useQuery({
    queryKey: GOALS_QUERY_KEYS.activityTypes,

    queryFn: async () => {
      const response = await goalsService.getActivityTypes();

      return extractActivityTypes(response);
    },

    staleTime: 5 * 60 * 1000,

    retry: 1,
  });
}


/* =========================================
   Weekly Matrix
========================================= */

export function useWeeklyMatrix(weekOf = null) {
  return useQuery({
    queryKey: [...GOALS_QUERY_KEYS.weeklyMatrix, weekOf],

    queryFn: async () => {
      const response = await goalsService.getWeeklyMatrix(
        weekOf ? { week_of: weekOf } : {}
      );

      if (!response?.success || !response?.data) {
        throw new Error(
          response?.message ||
          "دریافت ماتریس هفتگی ناموفق بود."
        );
      }

      return response.data;
    },

    staleTime: 30 * 1000,

    retry: 1,
  });
}


/* =========================================
   Monthly Heatmap
========================================= */

export function useMonthlyHeatmap(month = null) {
  return useQuery({
    queryKey: [...GOALS_QUERY_KEYS.monthlyHeatmap, month],

    queryFn: async () => {
      const response = await goalsService.getMonthlyHeatmap(
        month ? { month } : {}
      );

      if (!response?.success || !response?.data) {
        throw new Error(
          response?.message ||
          "دریافت تقویم ماهانه ناموفق بود."
        );
      }

      return response.data;
    },

    staleTime: 60 * 1000,

    retry: 1,
  });
}


/* =========================================
   Habit Weekly Schedule
========================================= */

export function useHabitSchedule(habitId) {
  return useQuery({
    queryKey: [
      ...GOALS_QUERY_KEYS.habitSchedule,
      habitId,
    ],

    queryFn: async () => {
      const response =
        await goalsService.getHabitSchedule(habitId);

      if (!response?.success || !response?.schedule) {
        throw new Error(
          response?.message ||
          "دریافت برنامه هفتگی ناموفق بود."
        );
      }

      return response.schedule;
    },

    enabled: Boolean(habitId),

    staleTime: 30 * 1000,

    retry: 1,
  });
}


/* =========================================
   Habit Reminders
========================================= */

export function useHabitReminders(habitId) {
  return useQuery({
    queryKey: [
      ...GOALS_QUERY_KEYS.habitReminders,
      habitId,
    ],

    queryFn: async () => {
      const response =
        await goalsService.getHabitReminders(habitId);

      if (!response?.success) {
        throw new Error(
          response?.message ||
          "دریافت یادآورها ناموفق بود."
        );
      }

      if (Array.isArray(response.data)) {
        return response.data;
      }

      if (Array.isArray(response.data?.reminders)) {
        return response.data.reminders;
      }

      if (Array.isArray(response.reminders)) {
        return response.reminders;
      }

      return [];
    },

    enabled: Boolean(habitId),

    staleTime: 15 * 1000,

    retry: 1,
  });
}


/* =========================================
   Habit Activity History
========================================= */

export function useHabitActivityHistory(
  habitId,
  params = {}
) {
  return useQuery({
    queryKey: [
      ...GOALS_QUERY_KEYS.habitActivityHistory,
      habitId,
      params,
    ],

    queryFn: async () => {
      const response =
        await goalsService.getHabitActivityHistory(
          habitId,
          params
        );

      if (!response?.success || !response?.data) {
        throw new Error(
          response?.message ||
          "دریافت تاریخچه فعالیت‌ها ناموفق بود."
        );
      }

      return response.data;
    },

    enabled: Boolean(habitId),

    staleTime: 15 * 1000,

    retry: 1,
  });
}