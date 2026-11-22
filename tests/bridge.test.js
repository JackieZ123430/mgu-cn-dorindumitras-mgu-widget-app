'use strict';
var assert=require('assert'),Bridge=require('../native/mgu-home/bridge');
async function main(){
    var calls=0,release,inputs=[],app={appId:'demo',localOnly:true,version:'1.0',applicationUuid:'11111111-1111-4111-8111-111111111111',entries:[{name:'MAIN',uuid:'22222222-2222-4222-8222-222222222222'}]};
    var b=new Bridge({read:function(){return{apps:[app]};},run:function(target,hint){calls++;inputs.push({target:target,hint:hint});return new Promise(function(resolve){release=resolve;});}});
    var key={appId:'demo',entryName:'MAIN'},one=b.launch(key),two=b.launch(key);assert.strictEqual(one,two);
    await new Promise(function(resolve){setImmediate(resolve);});assert.strictEqual(calls,1);assert.strictEqual(b.status().phase,'launching');
    release({worker:{ok:true,activation:{instance:'RemoteHmiApplicationInst7'}}});await one;assert.strictEqual(b.status().phase,'opened');
    var repeat=b.launchApp('demo');await new Promise(function(resolve){setImmediate(resolve);});
    assert.strictEqual(inputs[1].hint,'RemoteHmiApplicationInst7');
    release({worker:{ok:true,activation:{instance:'RemoteHmiApplicationInst7'}}});await repeat;
    app.version='2.0';app.entries[0].name='NEW';
    var updated=b.launchApp('demo');await new Promise(function(resolve){setImmediate(resolve);});
    assert.deepStrictEqual(inputs[2],{target:{appId:'demo',entryName:'NEW'},hint:null});
    release({worker:{ok:true}});await updated;
    assert.throws(function(){b.launch({appId:'missing',entryName:'MAIN'});},/APP_MISSING/);
    console.log('PASS: authoritative bridge selection and single shared native launch');
}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
