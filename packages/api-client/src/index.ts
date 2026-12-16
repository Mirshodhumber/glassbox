import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

export type { components, paths } from "./schema";

type Schemas = components["schemas"];

export type Run = Schemas["Run"];
export type Span = Schemas["Span"];
export type Trace = Schemas["Trace"];
export type TraceEvent = Schemas["TraceEvent"];
export type SpanType = Schemas["SpanType"];
export type RunStatus = Schemas["Status"];
export type StartRunRequest = Schemas["StartRunRequest"];
export type LinearRegressionParams = Schemas["LinearRegressionParams"];

/** A typed client: paths, request bodies and responses all come from the API's schema. */
export function createGlassboxClient(baseUrl: string) {
  return createClient<paths>({ baseUrl });
}

export type GlassboxClient = ReturnType<typeof createGlassboxClient>;
