// Loaded into the API process with `node --import` for the live contract test. The API's Pagar.me adapter builds its URL
// from the secret key (sk_test_* -> sdx-api.pagar.me, else api.pagar.me) and has no setting to change it, so calls to
// Pagar.me are redirected to the fake the contract test starts (same paths). Nothing in the API repository is modified.
const target = process.env.E2E_PAGARME_FAKE_URL;

if (target) {
  const original = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw);
    if (/^(sdx-)?api\.pagar\.me$/.test(url.hostname)) return original(`${target}${url.pathname}${url.search}`, init);
    return original(input, init);
  };
}
