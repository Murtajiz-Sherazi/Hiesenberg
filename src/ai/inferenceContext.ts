import { AsyncLocalStorage } from "node:async_hooks";
import type { InferenceRequest, InferenceResult } from "./inference";
const inference = new AsyncLocalStorage<(request: InferenceRequest) => Promise<InferenceResult>>();
export function boundInference() { return inference.getStore(); }
export function withInference<T>(adapter: (request: InferenceRequest) => Promise<InferenceResult>, operation: () => T): T { return inference.run(adapter, operation); }
