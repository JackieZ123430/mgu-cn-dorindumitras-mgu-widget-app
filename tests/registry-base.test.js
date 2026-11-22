'use strict';
var fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
var reader=require('../src/registry');
var root=fs.mkdtempSync(path.join(os.tmpdir(),'mgu-home-registry-test-'));
function put(name,value){var p=path.join(root,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(value));}
var uuid='11111111-1111-4111-8111-111111111111',entry='22222222-2222-4222-8222-222222222222';
function app(id,uid,register){
    if(register)put('oap_12201/data/apps/'+id+'.json',{userId:uid});
    put('oap_'+uid+'/source/package.json',{name:id,version:'1.0'});
    put('oap_'+uid+'/rhmiData/application.json',{application:{type:'OnlineApp',uuid:uuid,entryPoints:[{name:'MAIN',uuid:entry,private:false,textId:'TITLE'}]}});
    put('oap_'+uid+'/rhmiData/strings/en_GB.json',{TITLE:id+' title'});
}
try{
    app('demo_app',12203,true); app('stale_app',12204,false); app('wrong_pkg',12205,true);
    put('oap_12205/source/package.json',{name:'demo_app',version:'1'});
    app('many_entries',12206,true);put('oap_12206/rhmiData/application.json',{application:{type:'OnlineApp',uuid:uuid,entryPoints:[{name:'A',uuid:entry,private:false},{name:'B',uuid:entry,private:false}]}});
    app('private_app',12207,true);put('oap_12207/rhmiData/application.json',{application:{type:'OnlineApp',uuid:uuid,entryPoints:[{name:'MAIN',uuid:entry,private:true}]}});
    app('symlinked',12208,true);var d=path.join(root,'oap_12208/rhmiData/application.json');fs.unlinkSync(d);fs.symlinkSync(path.join(root,'oap_12203/rhmiData/application.json'),d);
    var original=fs.writeFileSync;fs.writeFileSync=function(){throw new Error('Unexpected write');};var result;
    try{result=reader.list({root:root,language:'ro_RO'});}finally{fs.writeFileSync=original;}
    assert.deepStrictEqual(result.apps.map(function(a){return a.appId;}),['demo_app']);
    assert.strictEqual(result.apps[0].title,'demo_app title');
    assert.strictEqual(result.unsupported[0].reason,'MULTIPLE_ENTRY_POINTS');
    assert.ok(result.issues.some(function(x){return x.code==='PACKAGE_ID_MISMATCH';}));
    assert.ok(result.issues.some(function(x){return x.code==='PATH_OUTSIDE_APP';}));
    assert.ok(result.issues.some(function(x){return x.code==='ENTRY_NOT_PUBLIC';}));
    put('oap_12201/data/apps/duplicate_uid.json',{userId:12203});assert.strictEqual(reader.list({root:root}).apps.length,0);
    fs.unlinkSync(path.join(root,'oap_12201/data/apps/duplicate_uid.json'));
    put('oap_12203/source/package.json',{name:'demo_app',version:'2.0'});
    put('oap_12203/rhmiData/application.json',{application:{type:'OnlineApp',uuid:uuid,entryPoints:[{name:'MAIN',uuid:'33333333-3333-4333-8333-333333333333',private:false,textId:'TITLE'}]}});
    result=reader.list({root:root,ownId:'some_other_app'});assert.strictEqual(result.apps[0].version,'2.0');
    assert.strictEqual(result.apps[0].entries[0].uuid,'33333333-3333-4333-8333-333333333333');
    assert.strictEqual(reader.list({root:root,ownId:'demo_app'}).apps.length,0);
    app('legacy_named',12209,true);app('legacy_unnamed',12210,true);
    put('oap_12209/source/package.json',{name:'legacy_named',version:'1',mguLocalOnly:true});
    put('oap_12210/source/package.json',{name:'legacy_unnamed',version:'1',mguLocalOnly:true});
    put('oap_12209/rhmiData/application.json',{application:{type:'OnlineApp',uuid:uuid,entryPoints:[{name:'MAIN',uuid:entry,private:null,textId:'TITLE'}]}});
    put('oap_12210/rhmiData/application.json',{application:{type:'OnlineApp',uuid:uuid,entryPoints:[{uuid:entry,textId:'TITLE'}]}});
    result=reader.list({root:root});assert.strictEqual(result.apps.find(function(a){return a.appId==='legacy_named';}).entries[0].name,'MAIN');
    var unnamed=result.apps.find(function(a){return a.appId==='legacy_unnamed';});assert.strictEqual(unnamed.entries[0].name,'@single');assert.strictEqual(unnamed.localOnly,true);
    var fresh='44444444-4444-4444-8444-444444444444';put('oap_12210/rhmiData/application.json',{application:{type:'OnlineApp',uuid:uuid,entryPoints:[{uuid:fresh,textId:'TITLE'}]}});
    result=reader.list({root:root});assert.strictEqual(require('../src/targets').resolve(result.apps,{appId:'legacy_unnamed',entryName:'@single'},'dorin_mguhome').entryUuid,fresh);
    assert.ok(result.issues.some(function(i){return i.appId==='private_app'&&i.code==='ENTRY_NOT_PUBLIC';}));
    put('oap_12210/rhmiData/application.json',{application:{type:'OnlineApp',uuid:uuid,entryPoints:[{uuid:fresh,textId:'TITLE'},{name:'internal',uuid:entry,private:true}]}});
    result=reader.list({root:root});
    assert.strictEqual(result.apps.find(function(a){return a.appId==='legacy_unnamed';}).entries[0].uuid,fresh);
    console.log('PASS: current manager registry only, package identity, fresh UUIDs, public single-entry policy, locale fallback, duplicate UID and path guards');
}finally{fs.rmSync(root,{recursive:true,force:true});}
