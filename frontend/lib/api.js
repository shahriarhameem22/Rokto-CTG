export class ApiError extends Error {
  constructor(status, detail, fields) {
    super(detail.en);
    Object.assign(this, { status, en: detail.en, bn: detail.bn, fields: fields || {} });
  }
}

const OFFLINE = {
  en: "We can't reach the server. It may be waking up, so please try again in a minute.",
  bn: "সার্ভারে পৌঁছানো যাচ্ছে না। এটি চালু হতে পারে, এক মিনিট পর আবার চেষ্টা করুন।",
};

export async function api(path, { method = "GET", body } = {}) {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { "x-rokto": "1", ...(body && !isForm ? { "Content-Type": "application/json" } : {}) },
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, OFFLINE);
  }
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data?.detail?.en ? data.detail : OFFLINE, data?.fields);
  return data;
}
