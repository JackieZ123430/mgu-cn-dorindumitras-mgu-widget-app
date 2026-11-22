'use strict';
// This worker runs only on the owner's MGU. Native libraries are never loaded
// on the development computer. The parent watchdog owns this process only.
var fs=require('fs'),path=require('path'),crypto=require('crypto');
var registry=require('./src/registry'),targets=require('./src/targets'),nativeApi=require('./src/native-launch');
var selected=JSON.parse(process.argv[2]||'null');
var TARGET=targets.selection(selected).appId;
var MAIN_SHA='ce7641a90324c5b4960538e398c0502cb5a3a06d17533926ac7528153454e718';
function check(ok,code){if(!ok)throw targets.error(code);}
function read(file,max){
    var fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
    try{
        var st=fs.fstatSync(fd);check(st.isFile()&&st.size<=max,'FILE_LIMIT');
        var data=Buffer.alloc(st.size),pos=0;
        while(pos<data.length){var n=fs.readSync(fd,data,pos,data.length-pos,pos);check(n>0,'SHORT_READ');pos+=n;}
        return data;
    }finally{fs.closeSync(fd);}
}
function descriptor(name){
    var base='/usr/lib/oap-mainapp/src-gen/',file=base+name;
    if(!fs.existsSync(file))file=base+'someip/'+name;
    return JSON.parse(read(file,1048576));
}
function send(stage){process.stdout.write('MGU_HOME_EVENT '+JSON.stringify({stage:stage})+'\n');}
function message(e){return String(e.code||e.message||'UNKNOWN_ERROR').replace(/\b[A-HJ-NPR-Z0-9]{17}\b/g,'[VIN-REDACTED]').replace(/[\x00-\x1f]/g,' ').slice(0,240);}
async function execute(){
    var native,result;
    try{
        send('checking_unit');
        check(process.platform==='linux'&&process.arch==='x64'&&process.versions.node.split('.')[0]==='8','UNIT_RUNTIME_MISMATCH');
        check(process.getuid()===0&&process.getgid()===0,'ROOT_CONTEXT_REQUIRED');
        var main='/usr/lib/oap-mainapp/src/main.bundle.js';if(!fs.existsSync(main))main='/usr/lib/oap-mainapp/src/main.js';
        check(crypto.createHash('sha256').update(read(main,16777216)).digest('hex')===MAIN_SHA,'UNIT_PROFILE_CHANGED');
        var apps=registry.list({ownId:'dorin_mguhome'}).apps.filter(function(app){return app.localOnly===true;});
        var candidates=apps.filter(function(a){return a.appId===TARGET;});check(candidates.length===1,'TEST_TARGET_UNAVAILABLE');
        var target=targets.resolve(apps,selected,'dorin_mguhome');
        var appConfig=descriptor('de_bmw_infotainment_telematic_oap_AppStart.json');
        var rhmiConfig=descriptor('de_bmw_infotainment_hmi_remote_RemoteHmiApplication.json');
        nativeApi.profile(appConfig,rhmiConfig,'mapped_state');send('unit_and_target_validated');
        // The native binding belongs to the user's own unit; it is not bundled.
        var binding=require('/usr/lib/someip.node');
        native=new nativeApi.NativeLauncher({native:binding,appConfig:appConfig,rhmiConfig:rhmiConfig,openMode:'mapped_state',emit:send,instanceHint:process.argv[3]});
        var activation=await native.activate(target);
        result={ok:activation.hmiStackConfirmed,target:TARGET,targetVersion:target.version,activation:activation,
            unitProfileChecked:true,targetPackagePatched:false,settingsCommandsSent:false};
        if(activation.confirmationError)result.error=activation.confirmationError;
    }catch(e){result={ok:false,target:TARGET,error:message(e),targetPackagePatched:false,settingsCommandsSent:false};}
    if(native)result.diagnostic=native.diagnostic;
    if(native){
        // Process exit closes any remaining read-only discovery connections.
        var timer;
        await Promise.race([native.close(),new Promise(function(resolve){timer=setTimeout(resolve,1500);})]);
        clearTimeout(timer);
    }
    return result;
}
function main(){
    execute().then(function(result){process.stdout.write('MGU_HOME_RESULT '+JSON.stringify(result)+'\n',function(){process.exit(result.ok?0:1);});},function(e){
        process.stdout.write('MGU_HOME_RESULT '+JSON.stringify({ok:false,target:TARGET,error:message(e)})+'\n',function(){process.exit(1);});
    });
}
if(require.main===module)main();
module.exports={main:main,execute:execute};
