const { createLoader } = require("./test-loader.cjs");
function databaseFixture(contextOverrides = {}) {
  let state = { revision: 0, data: {} };
  let commits = 0;
  let conflictOnce = false;
  const fetch = async (url, options) => {
    if (url.endsWith('/hb_read_state') || url.endsWith('/hb_cloud_read_state')) return {ok:true,json:async()=>structuredClone(state)};
    if (options.method !== 'POST') return { ok: true, json: async () => [structuredClone(state)] };
    const { expected_revision, new_data } = JSON.parse(options.body);
    if (conflictOnce) {
      conflictOnce = false;
      state.data.settings = [{ id: 'other', key: 'other-device', value: 'preserve', updatedAt: '' }];
      state.revision++;
    }
    if (expected_revision !== state.revision) return { ok: true, json: async () => false };
    state = { revision: state.revision + 1, data: new_data }; commits++;
    return { ok: true, json: async () => true };
  };
  const loader = createLoader({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'test' }, fetch, overrides: {
    '@/lib/accounts/context': {requireAccountContext:()=>({account:{id:'owner',account_type:'ADMIN',permissions:[],usage_limits:{}},sessionId:'test',sessionDigest:'test',...contextOverrides}),hasCapability:()=>true},
  } });
  const { JsonFileRepository } = loader('src/infrastructure/jsonFileRepository.ts');
  const repository = new JsonFileRepository();
  const { HeisenbergService } = loader('src/application/heisenbergService.ts');
  return { repository, service: new HeisenbergService(repository), conflict: () => { conflictOnce = true; }, state: () => state, commits: () => commits, load: loader };
}
exports.databaseFixture = databaseFixture;
