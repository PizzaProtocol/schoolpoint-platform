type CleanupTask = () => void | Promise<void>;

const registry = new Set<CleanupTask>();

export const cleanupRegistry = {
  register(task: CleanupTask): () => void {
    registry.add(task);
    return () => {
      registry.delete(task);
    };
  },

  async runAll(): Promise<void> {
    const promises = Array.from(registry).map(async (task) => {
      try {
        await task();
      } catch (error) {
        console.error('Core cleanup registry task failed:', error);
      }
    });

    await Promise.all(promises);
  },
};
