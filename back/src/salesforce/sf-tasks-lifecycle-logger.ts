export type SfTasksLifecycleLogger = {
  info: (message: string) => void;
  warn?: (message: string) => void;
};

export function createConsoleSfTasksLifecycleLogger(): SfTasksLifecycleLogger {
  return {
    info: (message) => {
      console.log(message);
    },
    warn: (message) => {
      console.warn(message);
    },
  };
}
