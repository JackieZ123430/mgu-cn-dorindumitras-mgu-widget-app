'use strict';
var assert=require('assert'),api=require('../native/mgu-home/recover-startup');
var unit='dorin-mgu-home.service',calls=[];
function options(eligible,active){return{context:{uid:0,gid:0},eligible:function(){return eligible;},exec:function(args){calls.push(args);return{status:args[0]==='is-active'&&!active?3:0,stdout:active?'active\n':'inactive\n'};}};}
api.recover(options(false,false));assert.deepStrictEqual(calls,[],'A fresh installation must retain the installer recmgr gate');
api.recover(options(true,false));assert.deepStrictEqual(calls,[['is-active',unit],['reset-failed',unit],['start',unit]]);
calls=[];api.recover(options(true,true));assert.deepStrictEqual(calls,[['is-active',unit]],'Do not restart an already active corrected service');
assert.throws(function(){api.recover({context:{uid:0,gid:12}});},/ROOT_CONTEXT/);
var fake={lstatSync:function(file){return{size:12000,uid:0,isFile:function(){return file==='old';},isSocket:function(){return file==='socket';},isSymbolicLink:function(){return false;}};},readFileSync:function(){return'fs.chownSync(socketPath,uid,-1)';}};
assert.strictEqual(api.eligible(fake,'old','socket'),true);
fake.readFileSync=function(){return'fs.chownSync(socketPath,uid,process.getgid())';};assert.strictEqual(api.eligible(fake,'old','socket'),false);
fake.lstatSync=function(){var e=Error('missing');e.code='ENOENT';throw e;};assert.strictEqual(api.eligible(fake,'old','socket'),false);
var failed=options(true,false);failed.exec=function(){return{status:1,stdout:'failed'};};assert.throws(function(){api.recover(failed);},/RECOVERY_FAILED/);
console.log('PASS: recovery only for the prior 0.2.0 unsigned-gid failure, bounded commands scoped to the own service, no fresh-install gate bypass or active-service restart');
