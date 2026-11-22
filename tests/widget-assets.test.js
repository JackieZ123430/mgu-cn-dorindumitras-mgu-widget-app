'use strict';
// Execute only the project's own Widget class with a fake RHMI application.
var assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm'),EventEmitter=require('events');
var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mgu-home-assets-'));
var runtime=fs.readFileSync(path.resolve(__dirname,'../kit/runtime/mgu.js'),'utf8');
var ownClass=runtime.slice(runtime.indexOf('class Widget {'),runtime.indexOf('/* ---------------- generic settings'));
var context={module:{exports:{}},fs:fs,path:path,RHMI_RES:dir,RUN_TAG:'test',SPEC:{id:'dorin_mguhome'},Buffer:Buffer,Promise:Promise,Date:Date,setTimeout:setTimeout,global:{},log:{info:function(){},warn:function(){},error:function(){}},widgetText:function(v){return v;}};
vm.runInNewContext(ownClass+'\nmodule.exports=Widget;',context);var Widget=context.module.exports;
function component(){var c=new EventEmitter(),created=[],destroyed=[];c.spawnedInstances={7:{widgetSize:2}};c.created=created;c.destroyed=destroyed;
    c.setValue=async function(){};c.getResourceBundle=function(){return{createResourceHandles:async function(paths){created.push.apply(created,paths);},getResourceHandle:function(f){return f;},destroyResourceHandles:async function(paths){destroyed.push.apply(destroyed,paths);}};};return c;}
async function main(){try{
    var a=component(),b=component(),rhmi={getByName:function(name){return name==='A'?a:b;}};
    var wa=new Widget({componentName:'A'}),wb=new Widget({componentName:'B'});wa.attach(rhmi);wb.attach(rhmi);
    function frame(n){return{d:Buffer.from([n,n,n,255]),png:function(){return Buffer.from([n]);}};}
    await wa.image(7,frame(1));await wb.image(7,frame(2));
    b.emit('visible',{spawnId:7,visible:false});b.emit('visible',{spawnId:7,visible:true});
    await wb.image(7,frame(2));assert.strictEqual(b.created.length,1);
    assert.notStrictEqual(a.created[0],b.created[0]);assert.strictEqual(fs.readFileSync(a.created[0])[0],1);assert.strictEqual(fs.readFileSync(b.created[0])[0],2);
    a.emit('destroyed',{spawnId:7});await Promise.resolve();
    assert.ok(!fs.existsSync(a.created[0]));assert.ok(fs.existsSync(b.created[0]));assert.strictEqual(b.destroyed.length,0);
    var tappedA=0,tappedB=0;wa.onTap(function(){tappedA++;});wb.onTap(function(){tappedB++;});b.emit('action',{spawnId:7});
    assert.strictEqual(tappedA,0);assert.strictEqual(tappedB,1);
    console.log('PASS: real widget class keeps resource files, handles, removal and taps independent for equal spawn IDs in different components');
}finally{fs.rmSync(dir,{recursive:true,force:true});}}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
