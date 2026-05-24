/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  moduleNameMapper: {
    // Map the native module to a manual mock
    '@react-native-ml-kit/text-recognition': '<rootDir>/__mocks__/@react-native-ml-kit/text-recognition.ts',
  },
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: { strict: true } }],
  },
  testMatch: ['**/__tests__/**/*.test.ts', '**/*.test.ts'],
};
