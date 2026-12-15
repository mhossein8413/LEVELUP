
import { useMutation, useQueryClient } from "@tanstack/react-query";

import goalsService from "../../../services/goalsService";
import { GOALS_QUERY_KEYS } from "./useGoalsData";

export function useGoalMutations() {
  const queryClient = useQueryClient();

  const refreshGoalsData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["goals"],
      }),
      queryClient.invalidateQueries({
        queryKey: ["dashboard"],
      }),
    ]);
  };

  const createHabit = useMutation({
    mutationFn: goalsService.createHabit,
    onSuccess: refreshGoalsData,
  });

  const updateHabit = useMutation({
    mutationFn: ({ habitId, payload }) =>
      goalsService.updateHabit(habitId, payload),
    onSuccess: refreshGoalsData,
  });

  const updateGoals = useMutation({
    mutationFn: ({ habitId, payload }) =>
      goalsService.updateHabitGoals(habitId, payload),
    onSuccess: refreshGoalsData,
  });

  const updateSchedule = useMutation({
    mutationFn: ({ habitId, payload }) =>
      goalsService.replaceHabitSchedule(habitId, payload),
    onSuccess: refreshGoalsData,
  });

  const createReminder = useMutation({
    mutationFn: ({ habitId, payload }) =>
      goalsService.createHabitReminder(habitId, payload),
    onSuccess: refreshGoalsData,
  });

  const updateReminder = useMutation({
    mutationFn: ({ habitId, reminderId, payload }) =>
      goalsService.updateHabitReminder(
        habitId,
        reminderId,
        payload
      ),
    onSuccess: refreshGoalsData,
  });

  const deleteReminder = useMutation({
    mutationFn: ({ habitId, reminderId }) =>
      goalsService.deleteHabitReminder(habitId, reminderId),
    onSuccess: refreshGoalsData,
  });

  return {
    createHabit,
    updateHabit,
    updateGoals,
    updateSchedule,
    createReminder,
    updateReminder,
    deleteReminder,
  };
}
