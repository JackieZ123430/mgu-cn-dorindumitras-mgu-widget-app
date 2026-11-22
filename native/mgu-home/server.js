'use strict';
var fs=require('fs'),net=require('net'),path=require('path'),Bridge=require('./bridge');
var registry=require('./src/registry'),runner=require('./worker-parent'),ProviderManager=require('./providers').Manager,details=require('./details');
function bounded(file,max,root){
    if(fs.realpathSync(file).indexOf(root+path.sep)!==0)throw Error('PATH_OUTSIDE_ROOT');
    var fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
    try{var st=fs.fstatSync(fd);if(!st.isFile()||st.size>max)throw Error('FILE_LIMIT');
        var data=Buffer.alloc(st.size),pos=0;while(pos<data.length){var n=fs.readSync(fd,data,pos,data.length-pos,pos);if(!n)throw Error('SHORT_READ');pos+=n;}return data;
    }finally{fs.closeSync(fd);}
}
function ownUid(root){
    var record=JSON.parse(bounded(path.join(root,'oap_12201/data/apps/dorin_mguhome.json'),262144,root));
    if(!Number.isInteger(record.userId)||record.userId<12203||record.userId>65534)throw Error('INVALID_OWNER_UID');
    var pkg=JSON.parse(bounded(path.join(root,'oap_'+record.userId+'/source/package.json'),262144,root));
    if(pkg.name!=='dorin_mguhome')throw Error('OWNER_ID_MISMATCH');return record.userId;
}
function icon(root,key,selected){
    selected=selected||registry.list({root:root,ownId:'dorin_mguhome'}).apps.find(function(a){return a.appId===key.appId&&a.entries[0].name===key.entryName;});
    if(!selected)throw Error('APP_UNAVAILABLE');
    var home=fs.realpathSync(path.join(root,'oap_'+selected.userId));
    var name=selected.entries[0].icon;
    if(typeof name!=='string'||!(/^[A-Za-z0-9_.-]{1,128}\.png$/i).test(name))return null;
    var file=path.join(home,'rhmiData/resources',name),real=fs.realpathSync(file);
    if(real.indexOf(home+path.sep)!==0)throw Error('ICON_PATH');
    var data=bounded(file,131072,home);
        if(data.length<33||data.toString('hex',0,8)!=='89504e470d0a1a0a'||data.readUInt32BE(16)>512||data.readUInt32BE(20)>512)return null;
        return data.toString('base64');
}
function create(options){
    options=options||{};var root=fs.realpathSync(options.root||'/var/opt/public/oap'),dir=options.directory||'/dev/shm/mgu-home';
    var socketPath=path.join(dir,'control.sock'),child=null;
    var bridge=new Bridge({read:options.read||function(language){return registry.list({root:root,language:language,ownId:'dorin_mguhome'});},
        run:options.run||function(target,hint){return runner.run({workerFile:path.join(__dirname,'worker.js'),target:target,targetAppId:target.appId,instanceHint:hint,onChild:function(c){child=c;}}).then(function(r){child=null;return r;});}});
    var providers=options.providers||new ProviderManager({root:root,directory:options.stateDirectory||'/var/opt/dorin-mgu-home/state',read:function(language){return bridge.list(language);},uid:function(){return ownUid(root);},icon:function(key,app){return icon(root,key,app);},detail:details.detail});
    if(!fs.existsSync(dir))fs.mkdirSync(dir,0o711);
    var st=fs.lstatSync(dir);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid())throw Error('INVALID_SOCKET_DIRECTORY');
    fs.chmodSync(dir,0o711);
    if(fs.existsSync(socketPath)){if(!fs.lstatSync(socketPath).isSocket())throw Error('INVALID_SOCKET_FILE');fs.unlinkSync(socketPath);}
    var server=net.createServer(function(socket){
        var buffer='',done=false;socket.setTimeout(55000,function(){socket.destroy();});socket.on('error',function(){});
        socket.on('data',function(data){
            if(done)return;buffer+=data.toString('utf8');if(Buffer.byteLength(buffer)>4096){done=true;socket.destroy();return;}
            var n=buffer.indexOf('\n');if(n<0)return;done=true;
            Promise.resolve().then(function(){var message=JSON.parse(buffer.slice(0,n)),args=message.args||{};
                if(message.op==='status')return bridge.status();
                if(message.op==='providers')return providers.refresh(args.language,args.force===true);
                if(message.op==='list')return bridge.list(args.language);
                if(message.op==='launchProvider'){
                    if(!Number.isInteger(args.componentId))throw Error('INVALID_COMPONENT');
                    var row=providers.state.records.find(function(record){return record.componentId===args.componentId;});
                    if(!row)throw Error('APP_MISSING');
                    return bridge.launchApp(row.appId,args.language);
                }
                if(message.op==='launch')return bridge.launch(args.target,args.language);
                if(message.op==='icon')return icon(root,require('./src/targets').selection(args.target));
                throw Error('UNKNOWN_OPERATION');
            }).then(function(value){socket.end(JSON.stringify({ok:true,value:value})+'\n');},function(e){socket.end(JSON.stringify({ok:false,error:e.code||e.message||'REQUEST_FAILED'})+'\n');});
        });
    });
    server.maxConnections=16;var owner=-1,timer;
    var nextProviders=0;
    function syncOwner(){var uid=0;try{uid=options.owner?options.owner():ownUid(root);}catch(e){}
        // Node 8 on the MGU rejects -1 before calling chown(2). Use the
        // service's real primary group (root in the installed unit).
        if(uid!==owner){fs.chownSync(socketPath,uid,process.getgid());fs.chmodSync(socketPath,0o600);owner=uid;}}
    return{bridge:bridge,socketPath:socketPath,start:function(){return new Promise(function(resolve,reject){server.once('error',reject);server.listen(socketPath,function(){try{syncOwner();timer=setInterval(function(){try{syncOwner();if(Date.now()>nextProviders){nextProviders=Date.now()+10000;providers.refresh();}}catch(e){}},2000);resolve();}catch(e){reject(e);}});});},
        stop:function(){clearInterval(timer);if(child){try{child.kill('SIGKILL');}catch(e){}}return new Promise(function(resolve){server.close(function(){resolve();});});}};
}
function main(){var app=create();app.start().then(function(){console.log('MGU widget app Service 0.2.9 ready');},function(e){console.error('MGU_HOME_BOOT_ERROR '+(e.stack||e.code||e.message));process.exit(1);});
    function stop(){app.stop().then(function(){process.exit(0);});setTimeout(function(){process.exit(0);},1000);}
    process.on('SIGTERM',stop);process.on('SIGINT',stop);
}
if(require.main===module)main();module.exports={create:create,ownUid:ownUid,main:main};
