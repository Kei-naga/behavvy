import { FixedClock, InMemoryBoardStore, InMemoryScmClient } from "./fakes/index.js";

export interface TestWorldOptions {
  initialTime?: Date | string;
}

export interface TestWorld {
  clock: FixedClock;
  scm: InMemoryScmClient;
  boardStore: InMemoryBoardStore;
}

export function createTestWorld(options: TestWorldOptions = {}): TestWorld {
  return {
    clock: new FixedClock(options.initialTime),
    scm: new InMemoryScmClient(),
    boardStore: new InMemoryBoardStore(),
  };
}
