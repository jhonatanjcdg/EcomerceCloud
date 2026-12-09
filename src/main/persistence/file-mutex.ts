import { AsyncLocalStorage } from 'node:async_hooks';

export class FileMutex {
  private readonly keyTails = new Map<string, Promise<void>>();
  private readonly globalStorage = new AsyncLocalStorage<boolean>();
  private globalTail: Promise<void> = Promise.resolve();
  private activeGlobalLock: Promise<void> | null = null;

  async runExclusive<T>(key: string, fn: () => Promise<T>): Promise<T> {
    if (this.globalStorage.getStore() === true) {
      return fn();
    }

    const previousKeyTask = this.keyTails.get(key) ?? Promise.resolve();
    const waitForGlobal = this.activeGlobalLock ?? Promise.resolve();

    let release!: () => void;
    const currentTask = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.keyTails.set(key, currentTask);

    try {
      await Promise.all([previousKeyTask, waitForGlobal]);
      if (this.activeGlobalLock) {
        await this.activeGlobalLock;
      }
      return await fn();
    } finally {
      release();
      if (this.keyTails.get(key) === currentTask) {
        this.keyTails.delete(key);
      }
    }
  }

  async runGlobalExclusive<T>(fn: () => Promise<T>): Promise<T> {
    if (this.globalStorage.getStore() === true) {
      return fn();
    }

    const previousGlobal = this.globalTail;

    let release!: () => void;
    const lockPromise = new Promise<void>((resolve) => {
      release = resolve;
    });

    this.globalTail = lockPromise;

    try {
      await previousGlobal;
      this.activeGlobalLock = lockPromise;
      const pendingKeys = Array.from(this.keyTails.values());
      if (pendingKeys.length > 0) {
        await Promise.all(pendingKeys);
      }
      return await this.globalStorage.run(true, fn);
    } finally {
      if (this.activeGlobalLock === lockPromise) {
        this.activeGlobalLock = null;
      }
      release();
    }
  }
}
