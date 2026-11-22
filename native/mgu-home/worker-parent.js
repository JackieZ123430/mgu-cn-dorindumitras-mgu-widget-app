'use strict';
// Own worker isolation bounds native stalls without touching MainApp or apps.
var fs=require('fs'),path=require('path'),zlib=require('zlib'),crypto=require('crypto');
var subprocess=require('child_process');
function sanitized(value){return String(value).replace(/\b[A-HJ-NPR-Z0-9]{17}\b/g,'[VIN-REDACTED]').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,240);}
function run(options){
    var spawn=options.spawn||subprocess.spawn,limit=options.limitMs||45000;
    var targetId=options.targetAppId||'dorin_ambientdrive';
    return new Promise(function(resolve){
        var child,events=[],nativeBytes=0,buffer='',worker=null,finished=false,timer,killTimer,reason=null;
        function finish(exitCode,signal){
            if(finished)return;finished=true;clearTimeout(timer);clearTimeout(killTimer);
            var result=worker||{ok:false,target:targetId,error:reason||'WORKER_NO_RESULT'};
            if(reason){result.ok=false;result.error=reason;}
            resolve({schema:'mgu-home-launch-test/2',createdAt:new Date().toISOString(),
                worker:result,events:events,exitCode:exitCode,signal:signal||null,nativeOutputBytes:nativeBytes,
                visualUserConfirmation:false,targetPackagePatched:false,settingsCommandsSent:false});
        }
        function stop(code){
            if(finished||reason)return;reason=code;
            try{child.kill('SIGKILL');}catch(e){}
            killTimer=setTimeout(function(){finish(null,'SIGKILL');},500);
        }
        function line(text){
            try{
                if(text.indexOf('MGU_HOME_EVENT ')===0){
                    var ev=JSON.parse(text.slice(15));
                    if(typeof ev.stage==='string'&&/^[a-z_]{1,64}$/.test(ev.stage)&&events.length<64){
                        events.push(ev.stage);if(options.onStage)options.onStage(ev.stage);
                    }
                }else if(text.indexOf('MGU_HOME_RESULT ')===0){
                    var record=JSON.parse(text.slice(16));
                    if(record.target===targetId&&typeof record.ok==='boolean')worker=record;
                }
            }catch(e){/* Native-library text is not a structured result. */}
        }
        var args=options.workerFile?[options.workerFile,JSON.stringify(options.target)]:['-e',options.workerSource];
        if(options.workerFile&&options.instanceHint)args.push(options.instanceHint);
        try{child=spawn(process.execPath,args,{stdio:['ignore','pipe','pipe']});}
        catch(e){reason='WORKER_SPAWN_'+sanitized(e.code||'ERROR');finish(null,null);return;}
        if(options.onChild)options.onChild(child);
        timer=setTimeout(function(){stop('WORKER_TIMEOUT');},limit);
        child.stdout.on('data',function(data){
            nativeBytes+=data.length;if(nativeBytes>1048576){stop('WORKER_OUTPUT_LIMIT');return;}
            buffer+=data.toString('utf8');var at;
            while((at=buffer.indexOf('\n'))>=0){line(buffer.slice(0,at));buffer=buffer.slice(at+1);}
            if(buffer.length>65536)stop('WORKER_LINE_LIMIT');
        });
        child.stderr.on('data',function(data){nativeBytes+=data.length;if(nativeBytes>1048576)stop('WORKER_OUTPUT_LIMIT');});
        child.on('error',function(e){reason='WORKER_SPAWN_'+sanitized(e.code||'ERROR');finish(null,null);});
        child.on('close',function(code,signal){if(buffer.length)line(buffer);finish(code,signal);});
    });
}
module.exports={run:run};
