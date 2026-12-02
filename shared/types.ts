export type Num = number | null;

export interface Model {
  id: string;
  name: string;
  creator: string;
  color: string;
  released: string | null;
  iq: number; // always present: unscored models are dropped
  priceIn: Num;
  priceOut: Num;
  costPerTask: Num;
  tps: Num;
  ttft: Num;
  cachePrice: Num;
  finance: Num;
  strategy: Num;
  legal: Num;
  engineering: Num;
  economics: Num;
  healthcare: Num;
}

// From AA's X-RateLimit-* headers on the last request of a refresh. reset is unix seconds.
export interface Quota {
  remaining: number;
  reset: number;
}

export interface Payload {
  fetchedAt: string;
  indexVersion: string;
  models: Model[];
  quota?: Quota;
}
