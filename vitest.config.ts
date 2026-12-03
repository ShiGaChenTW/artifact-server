import {configDefaults, defineConfig} from "vitest/config";

const excludedTests = [
  ...configDefaults.exclude,
  "tests/integration/**",
  "tests/pi-live/**",
  "tests/release/**",
];

// These files assert absolute section 13 latency budgets. Beside every other
// parallel test file they time CPU and disk contention, not the operation, so
// they run alone after the rest of the suite (ARTSV-38, FINDINGS.md).
const isolatedTimingTests = ["tests/smoke/file-management-performance.test.ts"];

const sharedTestOptions = {
  fileParallelism: true,
  pool: "forks",
  testTimeout: 15_000,
} as const;

export default defineConfig({
  test: {
    coverage: {
      include: ["src/**/*.ts"],
      exclude: [
        "src/external-storage/**/*.ts",
        "src/storage/postgres-*.ts",
        "src/storage/s3-object-storage.ts",
      ],
      provider: "v8",
      reporter: ["text", "json-summary", "html"],
      reportsDirectory: "coverage",
    },
    projects: [
      {
        test: {
          ...sharedTestOptions,
          exclude: [...excludedTests, ...isolatedTimingTests],
          include: ["tests/**/*.test.ts"],
          name: "suite",
          sequence: {groupOrder: 0},
        },
      },
      {
        test: {
          ...sharedTestOptions,
          exclude: excludedTests,
          include: isolatedTimingTests,
          name: "isolated-timing",
          sequence: {groupOrder: 1},
        },
      },
    ],
  },
});
