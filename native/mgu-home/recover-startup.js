'use strict';
// A stopped 0.2.0 can otherwise be skipped by the installer's restart policy.
// Recover only that known failure, after a prior listener attempt. Fresh
// installations retain the installer's normal recmgr/pending-boot handling.
var fs=require('fs'),path=require('path'),cp=require('child_process');
var UNIT='dorin-mgu-home.service';
function eligible(io,legacy,socket){
    try{
        var st=io.lstatSync(legacy),sock=io.lstatSync(socket);
        return st.isFile()&&!st.isSymbolicLink()&&st.size<131072&&sock.isSocket()&&!sock.isSymbolicLink()&&sock.uid===0&&
            io.readFileSync(legacy,'utf8').indexOf('fs.chownSync(socketPath,uid,-1)')>=0;
    }catch(e){if(e.code==='ENOENT')return false;throw e;}
}
function recover(options){
    options=options||{};
    var context=options.context||{uid:process.getuid(),gid:process.getgid()};
    if(context.uid!==0||context.gid!==0)throw Error('ROOT_CONTEXT_REQUIRED');
    var canRecover=options.eligible||function(){return eligible(fs,path.resolve(__dirname,'../0.2.0/server.js'),'/dev/shm/mgu-home/control.sock');};
    if(!canRecover())return{status:'MGU widget app startup remains managed by the installer'};
    var exec=options.exec||function(args){return cp.spawnSync('systemctl',args,{encoding:'utf8',timeout:10000,maxBuffer:65536});};
    var current=exec(['is-active',UNIT]);
    if(current.status===0&&String(current.stdout).trim()==='active')return{status:'MGU widget app Service is already active'};
    [['reset-failed',UNIT],['start',UNIT]].forEach(function(args){var result=exec(args);if(result.error||result.status!==0)throw Error('MGU_HOME_RECOVERY_FAILED: '+args[0]);});
    return{status:'MGU widget app Service started after the known 0.2.0 startup failure'};
}
if(require.main===module){try{console.log(JSON.stringify(recover()));}catch(e){console.error(e.stack||e.message);process.exitCode=1;}}
module.exports={recover:recover,eligible:eligible};
