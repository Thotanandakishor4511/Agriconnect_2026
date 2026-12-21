import { register } from 'node:module';

// Registers the local TypeScript resolver for Node's built-in test runner.
register('./loader.mjs', import.meta.url);
