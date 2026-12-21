// Run in a disposable Linux CI environment, or explicitly opt in locally.
// This never connects to a database, uses the operator's keyring or uploads anything.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {execFileSync,spawnSync}=require("node:child_process");
const {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,rmSync}=require("node:fs");
const {join}=require("node:path");
const {tmpdir}=require("node:os");
const enabled=process.platform==="linux"&&(process.env.GITHUB_ACTIONS==="true"||process.env.FIELDHERO_TEST_ARCHIVE==="1");

test("fictional backup encrypts, copies, restores every byte and refuses overwrite",{
 skip:enabled?false:"Linux with GPG and Python 3.12 required. Opt in with FIELDHERO_TEST_ARCHIVE=1.",
 timeout:90000
},()=>{
 const root=mkdtempSync(join(tmpdir(),"fh-recovery-"));
 const home=join(root,"keys"),source=join(root,"source"),dest=join(root,"restore");
 const first=join(root,"backup.gpg"),second=join(root,"copy.gpg");
 const opts={env:{PATH:process.env.PATH,HOME:root,GNUPGHOME:home,LANG:"C.UTF-8"},
   timeout:30000,stdio:["ignore","pipe","pipe"]};
 const run=(cmd,...args)=>execFileSync(cmd,args,opts);
 const script="scripts/backup-archive.py";
 try{
   mkdirSync(home,{mode:0o700});
   run("gpg","--batch","--pinentry-mode","loopback","--passphrase","","--quick-generate-key",
     "Fictional backup QA <qa@example.invalid>","default","default","1d");
   const key=run("gpg","--batch","--with-colons","--list-keys").toString()
     .split("\n").find(line=>line.startsWith("fpr:")).split(":")[9];
   assert.match(key,/^[0-9A-F]{40,64}$/);
   mkdirSync(join(source,"files","sample photos"),{recursive:true});
   const data={
     "schema.sql":Buffer.from("create table fictional_records(id int primary key);"),
     "roles.sql":Buffer.from("-- Fictional role only"),
     "data.sql":Buffer.from("insert into fictional_records values(1);"),
     "files/empty.bin":Buffer.alloc(0),
     "files/sample photos/blob.bin":Buffer.alloc(2*1024*1024+1,0x7f)
   };
   for(const [file,bytes] of Object.entries(data))writeFileSync(join(source,file),bytes);
   run("python3",script,"pack",source,first,key);
   copyFileSync(first,second);
   assert.deepEqual(readFileSync(first),readFileSync(second));
   run("python3",script,"verify",second,dest);
   for(const [file,bytes] of Object.entries(data))assert.deepEqual(readFileSync(join(dest,file)),bytes);
   for(const args of [["pack",source,first,key],["verify",second,dest]]){
     const result=spawnSync("python3",[script,...args],opts);
     assert.equal(result.status,1);
     assert.match(result.stderr.toString(),/ValueError: (Use existing source and a new archive|Verification destination must not exist)/);
   }
   assert.deepEqual(readFileSync(first),readFileSync(second));
 }finally{
   spawnSync("gpgconf",["--kill","gpg-agent"],opts);
   rmSync(root,{recursive:true,force:true});
 }
});
