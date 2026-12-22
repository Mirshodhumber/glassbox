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
export type HousePricesParams = Schemas["HousePricesParams"];
export type DigitsParams = Schemas["DigitsParams"];
export type Metric = Schemas["Metric"];

export type JourneySummary = Schemas["JourneySummary"];
export type Journey = Schemas["Journey"];
export type StationSummary = Schemas["StationSummary"];
export type Histogram = Schemas["Histogram"];
export type Point = Schemas["Point"];
export type Scores = Schemas["Scores"];
export type DataStation = Schemas["DataStation"];
export type GeoPoint = Schemas["GeoPoint"];
export type CleanStation = Schemas["CleanStation"];
export type CleanPoint = Schemas["CleanPoint"];
export type FeaturesStation = Schemas["FeaturesStation"];
export type TrainStation = Schemas["TrainStation"];
export type EpochModel = Schemas["EpochModel"];
export type EvaluateStation = Schemas["EvaluateStation"];
export type PredictStation = Schemas["PredictStation"];
export type DigitImage = Schemas["DigitImage"];
export type DigitsDataStation = Schemas["DigitsDataStation"];
export type DigitsPrepareStation = Schemas["DigitsPrepareStation"];
export type DigitsNetworkStation = Schemas["DigitsNetworkStation"];
export type DigitsTrainStation = Schemas["DigitsTrainStation"];
export type TrainCheckpoint = Schemas["TrainCheckpoint"];
export type DigitsEvaluateStation = Schemas["DigitsEvaluateStation"];
export type Mistake = Schemas["Mistake"];
export type DigitsPredictStation = Schemas["DigitsPredictStation"];
export type Layer = Schemas["Layer"];
export type TokenPiece = Schemas["TokenPiece"];
export type TokenizeResult = Schemas["TokenizeResult"];
export type EnginePartOut = Schemas["EnginePartOut"];
export type EngineStepOut = Schemas["EngineStepOut"];
export type EngineRun = Schemas["EngineRun"];
export type LmStoriesStation = Schemas["LmStoriesStation"];
export type LmTokensStation = Schemas["LmTokensStation"];
export type LmLearningStation = Schemas["LmLearningStation"];
export type LmEngineStation = Schemas["LmEngineStation"];
export type StationData =
  | DataStation
  | CleanStation
  | FeaturesStation
  | TrainStation
  | EvaluateStation
  | PredictStation
  | DigitsDataStation
  | DigitsPrepareStation
  | DigitsNetworkStation
  | DigitsTrainStation
  | DigitsEvaluateStation
  | DigitsPredictStation
  | LmStoriesStation
  | LmTokensStation
  | LmLearningStation
  | LmEngineStation;
export type HousePriceInput = Schemas["HousePriceInput"];
export type Prediction = Schemas["Prediction"];
export type DigitInput = Schemas["DigitInput"];
export type DigitPrediction = Schemas["DigitPrediction"];
export type NextTokensInput = Schemas["NextTokensInput"];
export type TokenizeInput = Schemas["TokenizeInput"];
export type AssistantStatus = Schemas["AssistantStatus"];
export type AssistantMode = AssistantStatus["mode"];
export type ShowcaseItem = Schemas["ShowcaseItem"];
export type ChatRequest = Schemas["ChatRequest"];
export type ChatTurn = Schemas["ChatTurn"];

/** A typed client: paths, request bodies and responses all come from the API's schema. */
export function createGlassboxClient(baseUrl: string) {
  return createClient<paths>({ baseUrl });
}

export type GlassboxClient = ReturnType<typeof createGlassboxClient>;
