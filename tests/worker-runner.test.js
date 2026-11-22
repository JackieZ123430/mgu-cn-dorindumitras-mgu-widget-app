'use strict';
var assert=require('assert'),EventEmitter=require('events'),Stream=require('stream').PassThrough,runner=require('../native/mgu-home/worker-parent');
async function main(){
    var childSeen=false;
    var result=await runner.run({targetAppId:'another_app',target:{appId:'another_app',entryName:'MAIN'},workerFile:'/own/worker.js',onChild:function(){childSeen=true;},
        spawn:function(exe,args){
            assert.deepStrictEqual(args,['/own/worker.js','{"appId":"another_app","entryName":"MAIN"}']);
            var child=new EventEmitter();child.stdout=new Stream();child.stderr=new Stream();child.kill=function(){};
            setImmediate(function(){child.stdout.write('MGU_HOME_RESULT {"ok":true,"target":"another_app"}\n');child.emit('close',0,null);});return child;
        }});
    assert.strictEqual(result.worker.ok,true);assert.strictEqual(result.worker.target,'another_app');assert.ok(childSeen);
    console.log('PASS: arbitrary validated app identity passed as an argument, with own-worker tracking');
}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
