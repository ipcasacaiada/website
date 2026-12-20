export function readAccount(options: {
  account: string;
  token: string;
  now: number;
  request: typeof fetch;
}): Promise<{
  bytes: number;
  writes: number;
  reads: number;
  recent: { writes: number; reads: number };
}>;
