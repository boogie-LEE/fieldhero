const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=f=>fs.readFileSync(f,'utf8');
const routes={};
new Function("exports",ts.transpileModule(read('lib/pilot-routes.ts'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(routes);
test("Navigation and edge access use the same beta route list",()=>{
 const shell=read("components/AppShell.tsx");
 assert(shell.includes('pilotPages.has(n.href)'));
 assert(read('middleware.ts').includes('!pilotPath(path)'));
 for(const path of routes.pilotPages){
  assert(shell.includes('href:"'+path+'"')||shell.includes('href: "'+path+'"'),path);
  assert(fs.existsSync('app'+path+'/page.tsx'),path);
  assert(routes.pilotPath(path));
 }
 for(const path of ['/schedule','/finance','/analytics','/inventory','/jobs','/search','/offline-workspace.html','/pilot-pass','/reports','/api/offline','/pwa-icons/192','/pwa-icons/512','/pwa-icons/maskable'])assert(routes.pilotPath(path),path);
 for(const path of ['/hq','/admin','/signup','/accept-invite','/auth/callback','/api/payments/webhook','/api/payments','/api/offline/other','/settings/account','/update-password'])assert.equal(routes.pilotPath(path),false,path);
 assert(!read('app/subscriptions/page.tsx').includes('checkout.paystack.com'));
 assert(!read('app/employees/page.tsx').includes('invite-employee'));
});
