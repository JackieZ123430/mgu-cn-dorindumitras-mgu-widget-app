'use strict';
var fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert'),server=require('../native/mgu-home/server'),client=require('../native/mgu-home/client');
async function main(){
    var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mgu-home-ipc-')),service;
    var chown=fs.chownSync,ownership=[];
    // Match the strict argument validation seen on the vehicle's Node 8,
    // even when the development machine accepts the POSIX -1 sentinel.
    fs.chownSync=function(file,uid,gid){
        if(!Number.isInteger(gid)||gid<0||gid>0xffffffff)throw TypeError('gid must be an unsigned int');
        if(!Number.isInteger(uid)||uid<0||uid>0xffffffff)throw TypeError('uid must be an unsigned int');
        ownership.push({uid:uid,gid:gid});return chown(file,uid,gid);
    };
    try{
        var launches=[],apps=[];
        var providers={state:{records:[]},refresh:function(){return{schema:1,records:this.state.records};}};
        service=server.create({providers:providers,root:dir,directory:path.join(dir,'socket'),owner:function(){return process.getuid();},read:function(){return{apps:apps,unsupported:[],issues:[]};},run:function(target){launches.push(target);return{worker:{ok:true}};}});
        await service.start();assert.strictEqual(fs.statSync(service.socketPath).mode&0o777,0o600);
        assert.deepStrictEqual(ownership,[{uid:process.getuid(),gid:process.getgid()}]);
        assert.strictEqual(fs.statSync(service.socketPath).gid,process.getgid());
        assert.strictEqual((await client.request('status',{},1000,service.socketPath)).version,'0.2.9');
        assert.deepStrictEqual((await client.request('list',{},1000,service.socketPath)).apps,[]);
        await assert.rejects(client.request('launch',{target:{appId:'not_installed',entryName:'MAIN'}},1000,service.socketPath),/APP_MISSING/);
        assert.strictEqual((await client.request('providers',{},1000,service.socketPath)).schema,1);
        apps.push({appId:'installed',localOnly:true,applicationUuid:'11111111-1111-4111-8111-111111111111',entries:[{name:'CURRENT',uuid:'22222222-2222-4222-8222-222222222222'}]});
        providers.state.records.push({componentId:1005,appId:'installed',entryName:'OLD'});
        var launch=await client.request('launchProvider',{componentId:1005},1000,service.socketPath);
        assert.strictEqual(launch.phase,'opened');
        await assert.rejects(client.request('launchProvider',{componentId:1006},1000,service.socketPath),/APP_MISSING/);
        assert.deepStrictEqual(launches,[{appId:'installed',entryName:'CURRENT'}]);
        await assert.rejects(client.request('unknown',{},1000,service.socketPath),/UNKNOWN_OPERATION/);
        console.log('PASS: real local IPC with strict Node 8 UID/GID validation, private socket, list/status/providers and invalid requests without native execution');
    }finally{fs.chownSync=chown;if(service)await service.stop();fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
