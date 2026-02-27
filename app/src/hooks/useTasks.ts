import { useTasksStore } from '../stores/tasksStore';

export const useTasks = () => {
  const { tasks, loading, error, addTask, updateTask, importTasks, archiveTask, restoreTask, deleteTask, subscribe, unsubscribe } = useTasksStore();
  return { tasks, loading, error, addTask, updateTask, importTasks, archiveTask, restoreTask, deleteTask, subscribe, unsubscribe };
};
