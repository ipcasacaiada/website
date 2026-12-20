const classA = new Set(
  "ListBuckets PutBucket ListObjects ListObjectsV2 PutObject CopyObject CompleteMultipartUpload CreateMultipartUpload LifecycleStorageTierTransition ListMultipartUploads UploadPart UploadPartCopy ListParts PutBucketEncryption PutBucketCors PutBucketLifecycleConfiguration".split(
    " ",
  ),
);
const classB = new Set(
  "HeadBucket HeadObject GetObject UsageSummary GetBucketEncryption GetBucketCors GetBucketLifecycleConfiguration".split(
    " ",
  ),
);
const free = new Set(["DeleteObject", "DeleteBucket", "AbortMultipartUpload"]);
const limit = 10000;
const day = 86_400_000;
const query = `query R2Usage($accountTag: string!, $start: Time, $week: Time, $end: Time) {
 viewer {
  accounts(filter: {accountTag:$accountTag}) {
    period:r2OperationsAdaptiveGroups(limit:10000, filter:{datetime_geq:$start,datetime_leq:$end}) {
      dimensions { actionType }
      sum { requests }
    }
    recent:r2OperationsAdaptiveGroups(limit:10000, filter:{datetime_geq:$week,datetime_leq:$end}) {
      dimensions { actionType }
      sum { requests }
    }
    storage:r2StorageAdaptiveGroups(limit:10000,filter:{datetime_geq:$start,datetime_leq:$end}){
      dimensions { bucketName }
      max { payloadSize metadataSize }
    }
  }
 }
}`;

function validCount(n) {
  if (!Number.isSafeInteger(n) || n < 0) throw Error("Métrica inválida.");
  return n;
}
function countOperations(rows) {
  if (!Array.isArray(rows) || rows.length >= limit) throw Error("Operações incompletas.");
  const result = { writes: 0, reads: 0 };
  for (const row of rows) {
    const action = row.dimensions.actionType;
    const n = validCount(row.sum.requests);
    if (classA.has(action)) result.writes += n;
    else if (classB.has(action)) result.reads += n;
    else if (!free.has(action))
      throw Error("Operação desconhecida. Conferir a classificação no painel.");
  }
  return result;
}
export async function readAccount({ account, token, now = Date.now(), request = fetch }) {
  if (!/^[a-f0-9]{32}$/i.test(account ?? "") || !token)
    throw Error("Configure o ID da conta e o token exclusivo de leitura de Analytics.");
  const date = (days) => new Date(now - days * day).toISOString().split(".")[0] + "Z";
  const response = await request("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(20000),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      variables: { accountTag: account, start: date(31), week: date(7), end: date(0) },
    }),
  });
  if (!response.ok) throw Error("Falha na leitura do Analytics. HTTP " + response.status);
  const { data, errors } = await response.json();
  const accounts = data?.viewer?.accounts;
  if (errors?.length || accounts?.length !== 1)
    throw Error("Analytics indisponível ou leitura incompleta.");
  const { period, recent, storage } = accounts[0];
  if (!Array.isArray(storage) || !storage.length || storage.length >= limit)
    throw Error("Sem amostra confiável de armazenamento. Conferir o painel.");
  // Sum bucket peaks (including metadata) for a conservative envelope, not a bill.
  const bytes = storage.reduce(
    (total, row) => total + validCount(row.max.payloadSize) + validCount(row.max.metadataSize),
    0,
  );
  return { bytes, ...countOperations(period), recent: countOperations(recent) };
}
