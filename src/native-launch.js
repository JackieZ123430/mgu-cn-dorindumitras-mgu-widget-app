'use strict';
// Root-side activation using the unit's generated protocol descriptions.
// No target app code, resources, service units or saved settings are changed.
var errors=require('./targets');
var FOREGROUND_CONFIRM_MS=800;
var DISCOVERY_CONCURRENCY=8;
async function inBatches(items,operation){
    var results=[];
    for(var offset=0;offset<items.length;offset+=DISCOVERY_CONCURRENCY){
        var batch=items.slice(offset,offset+DISCOVERY_CONCURRENCY);
        results=results.concat(await Promise.all(batch.map(operation)));
    }
    return results;
}
function check(ok,code){if(!ok)throw errors.error(code);}
function code(value,key,ok){return value && (value[key]===ok || value[key]===0);}
function temporaryTransportError(error){
    return /timed? ?out|timeout|service (?:is )?unavailable|service (?:is )?not available/i.test(String(error&&error.message||error));
}
function rootApp(stack){return stack instanceof Map?stack.has('ROOT_APP'):!!stack&&Object.prototype.hasOwnProperty.call(stack,'ROOT_APP');}
function includesEntry(entries,uuid){return entries instanceof Map?entries.has(uuid):!!entries&&Object.prototype.hasOwnProperty.call(entries,uuid);}
function mappedEntry(entries,uuid){return entries instanceof Map?entries.get(uuid):entries&&entries[uuid];}
function stackInfo(stack){
    var result={};
    var keys=stack instanceof Map?Array.from(stack.keys()):Object.keys(stack||{});
    keys.slice(0,16).forEach(function(key){
        if(typeof key!=='string'||!/^[A-Za-z0-9_]{1,64}$/.test(key))return;
        var value=stack instanceof Map?stack.get(key):stack[key];
        result[key]=Array.isArray(value)?value.filter(function(n){return Number.isInteger(n)&&n>=0&&n<=4294967295;}).slice(0,32):[];
    });
    return result;
}
function fields(schema){return schema&&schema.t==='Struct'&&schema.e?schema.e.map(function(x){return x.n+':'+x.t;}).join(','):'';}
function profile(app,rhmi,openMode){
    var stateMode=openMode==='mapped_state';
    check(openMode===undefined||openMode==='entry'||stateMode,'INVALID_OPEN_MODE');
    check(app && app.serviceId===63946 && app.version.major===0 && app.version.minor===1 &&
        app.instances.MainAppInst1===128 && app.methods.startApp.id===1 &&
        fields(app.methods.startApp.schema)==='appId:Utf8D,parameters:ArrayD' &&
        app.methods.startApp.schema.e[1].e.t==='Utf8D' &&
        app.methods.startApp.retSchema.e[0].n==='StartAppErrors' &&
        app.methods.startApp.retSchema.e[0].e.OK===0,'APPSTART_PROFILE_MISMATCH');
    var openMethod=stateMode?'openState':'openEntryState';
    var operation=rhmi&&rhmi.methods&&rhmi.methods[openMethod];
    check(rhmi && rhmi.serviceId===64680 && rhmi.version.major===1 && rhmi.version.minor===0 && operation &&
        operation.id===(stateMode?10:9) && fields(operation.schema)===(stateMode?'remoteStateId:UInt32':'entryUuid:Utf8D') &&
        operation.retSchema.e[0].n==='RemoteError' && operation.retSchema.e[0].e.STATUS_OK===0 &&
        rhmi.fields.uuid.getter.id===1 && rhmi.fields.entryPoints.getter.id===2 && rhmi.fields.applicationStack.getter.id===3,
        'RHMI_PROFILE_MISMATCH');
    var names=Object.keys(rhmi.instances);
    check(names.length>0 && names.length<=512 && names.every(function(n){return /^RemoteHmiApplicationInst\d+$/.test(n);}), 'RHMI_INSTANCE_LIMIT');
    // Expose only the operations used by this launcher to the native binding.
    var methods={};methods[openMethod]=operation;
    return {openMethod:openMethod,app:{name:app.name,serviceId:app.serviceId,version:app.version,instances:app.instances,
            methods:{startApp:app.methods.startApp},fields:{},events:{},eventGroups:{fields:{},events:{}}},
        rhmi:{name:rhmi.name,serviceId:rhmi.serviceId,version:rhmi.version,instances:rhmi.instances,
            methods:methods,fields:{uuid:rhmi.fields.uuid,
                entryPoints:rhmi.fields.entryPoints,applicationStack:rhmi.fields.applicationStack},
            events:{},eventGroups:rhmi.eventGroups},names:names};
}
function NativeLauncher(options){
    this.native=options.native; this.config=profile(options.appConfig,options.rhmiConfig,options.openMode);
    this.emit=options.emit||function(){};this.delay=options.delay||function(ms){return new Promise(function(resolve){setTimeout(resolve,ms);});};
    this.now=options.now||function(){var t=process.hrtime();return t[0]*1000+t[1]/1000000;};
    this.instanceHint=options.instanceHint;
    this.proxies=[]; this.failedInstances=0;this.diagnostic={openMethod:this.config.openMethod};
}
NativeLauncher.prototype.tick=function(fn){return new Promise(function(resolve,reject){setImmediate(function(){try{Promise.resolve(fn()).then(resolve,reject);}catch(e){reject(e);}});});};
NativeLauncher.prototype.build=async function(config,name){
    var self=this,p=await self.tick(function(){return self.native.buildProxy(config,name);});
    // Keep a handle even if initialization fails, so cleanup can release it.
    self.proxies.push(p);
    await self.tick(function(){return p.init();});
    var state={proxy:p,name:name,available:false,lastUuid:null};
    if(typeof p.subscribeToAvailability==='function')await self.tick(function(){return p.subscribeToAvailability(function(a){state.available=!!a;});});
    state.available=state.available || (typeof p.isAvailable==='function' && !!p.isAvailable());
    return state;
};
NativeLauncher.prototype.available=function(state){
    // Prefer the binding's current view over an older availability event.
    return typeof state.proxy.isAvailable==='function'?!!state.proxy.isAvailable():state.available;
};
NativeLauncher.prototype.get=function(state,name){var self=this;return self.tick(function(){return state.proxy.getValue(name,600);});};
NativeLauncher.prototype.call=function(state,name,value,timeout){var self=this;return self.tick(function(){return state.proxy.callMethod(name,value,timeout);});};
NativeLauncher.prototype.activate=async function(target){
    var self=this;
    self.diagnostic.target={appId:target&&target.appId,applicationUuid:target&&target.applicationUuid,entryUuid:target&&target.entryUuid};
    var validUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    check(target && typeof target.appId==='string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(target.appId) &&
        typeof target.applicationUuid==='string' && validUuid.test(target.applicationUuid) &&
        typeof target.entryUuid==='string' && validUuid.test(target.entryUuid),'INVALID_NATIVE_TARGET');
    var began=self.now();
    function markForeground(){
        if(self.diagnostic.firstForegroundMs===undefined)self.diagnostic.firstForegroundMs=Math.round(self.now()-began);
    }
    self.emit('appstart_connect');
    var start=await self.build(self.config.app,'MainAppInst1'),until=self.now()+5000;
    while(!self.available(start) && self.now()<until)await self.delay(100);
    check(self.available(start),'APPSTART_UNAVAILABLE');
    var states=[];
    function owns(uuid){return typeof uuid==='string'&&uuid.toLowerCase()===target.applicationUuid;}
    var verifiedHint=null;
    if(self.config.names.indexOf(self.instanceHint)!==-1){
        try{
            var hinted=await self.build(self.config.rhmi,self.instanceHint);
            states.push(hinted);
            if(!self.available(hinted))await self.delay(80);
            if(self.available(hinted)&&owns(await self.get(hinted,'uuid'))){
                verifiedHint=hinted;
                self.emit('rhmi_hint_verified');
            }
        }catch(error){/* Endpoint allocation can change across app restarts. */}
    }
    async function prepare(){
        var prepared=new Set(states.map(function(state){return state.name;}));
        var remaining=self.config.names.filter(function(name){return !prepared.has(name);});
        var discovered=await inBatches(remaining,async function(name){
            try{return await self.build(self.config.rhmi,name);}
            catch(error){self.failedInstances++;return null;}
        });
        check(self.failedInstances===0,'RHMI_DISCOVERY_INCOMPLETE');
        states=states.concat(discovered);
    }
    // A cold start can briefly publish its interface and exit while the app
    // is still in the background. Subscribe before requesting startup.
    if(!verifiedHint)await prepare();
    self.diagnostic.discoveryReadyMs=Math.round(self.now()-began);
    self.emit('rhmi_discovery_ready');
    var existing=new Set(states.filter(function(state){return self.available(state);}).map(function(state){return state.name;}));
    var requestedAt=self.now(),reply=null,startFailure=null,settledAt=null;
    self.emit('appstart_request');
    var starting=self.call(start,'startApp',{appId:target.appId,parameters:[]},12000).then(function(result){
        reply=result;
        settledAt=self.now();
        self.diagnostic.appStartReply=reply;
        self.diagnostic.startMs=Math.round(settledAt-requestedAt);
        if(code(reply,'StartAppErrors','OK'))self.emit('appstart_accepted');
    },function(error){startFailure=error;settledAt=self.now();});
    async function discover(){
        do{
            if(startFailure||settledAt!==null&&!code(reply,'StartAppErrors','OK'))return null;
            var available=states.filter(function(state){return self.available(state);});
            available.sort(function(a,b){return Number(existing.has(a.name))-Number(existing.has(b.name));});
            var matches=(await inBatches(available,async function(state){
                try{if(owns(await self.get(state,'uuid')))return state;}
                catch(error){/* A departing app can disappear mid-read. */}
                return null;
            })).filter(Boolean);
            check(matches.length<=1,'RHMI_UUID_AMBIGUOUS');
            if(matches.length===1)return matches[0];
            await self.delay(75);
        }while(self.now()<(settledAt===null?requestedAt+13000:settledAt+8000));
        return null;
    }
    var match=verifiedHint||await discover();
    await starting;
    if(startFailure)throw startFailure;
    check(code(reply,'StartAppErrors','OK'),'APPSTART_'+String(reply&&reply.StartAppErrors||'INVALID_RESPONSE'));
    if(verifiedHint){
        try{if(!owns(await self.get(verifiedHint,'uuid')))match=null;}
        catch(error){match=null;}
        if(!match){await prepare();match=await discover();}
    }
    var accepted=reply;
    check(match,'RHMI_TARGET_NOT_FOUND');
    self.diagnostic.rhmiInstance=match.name;
    self.emit('rhmi_target_found');
    var before,openResult=null,stateId,hasEntry=false,ready=false;
    until=self.now()+4000;
    do{
        try{
            check(owns(await self.get(match,'uuid')),'RHMI_TARGET_CHANGED');
            // Apps can handle AppStart before publishing an entry map.
            before=await self.get(match,'applicationStack');
            if(rootApp(before)){markForeground();ready=true;break;}
            var entries=await self.get(match,'entryPoints');
            hasEntry=includesEntry(entries,target.entryUuid);
            stateId=mappedEntry(entries,target.entryUuid);
            var valid=hasEntry&&(self.config.openMethod!=='openState'||Number.isInteger(stateId)&&stateId>0&&stateId<=4294967295);
            if(valid){
                check(owns(await self.get(match,'uuid')),'RHMI_TARGET_CHANGED');
                ready=true;
            }
        }catch(error){
            if(!temporaryTransportError(error))throw error;
            self.diagnostic.prepareReadRetries=(self.diagnostic.prepareReadRetries||0)+1;
        }
        if(!ready&&self.now()<until)await self.delay(150);
    }while(!ready&&self.now()<until);
    check(ready,self.diagnostic.prepareReadRetries?'RHMI_PREPARE_UNCONFIRMED':hasEntry?'INVALID_MAPPED_STATE':'ENTRY_NOT_MAPPED');
    self.diagnostic.mappedStateId=stateId;
    self.diagnostic.stackBefore=stackInfo(before);
    var uncertainOpenReply=false;
    if(!rootApp(before)){
        var stateMode=self.config.openMethod==='openState';
        self.emit(stateMode?'mapped_state_open_request':'entry_open_request');
        try{
            openResult=await self.call(match,self.config.openMethod,stateMode?{remoteStateId:stateId}:{entryUuid:target.entryUuid},5000);
        }catch(error){
            if(!temporaryTransportError(error))throw error;
            uncertainOpenReply=true;
            self.diagnostic.openReplyUnknown=true;
        }
        if(!uncertainOpenReply){
            self.diagnostic.openReply=openResult;
            check(code(openResult,'RemoteError','STATUS_OK'),(stateMode?'STATE_OPEN_':'ENTRY_OPEN_')+String(openResult&&openResult.RemoteError||'INVALID_RESPONSE'));
        }
    }else self.emit('entry_already_foreground');
    until=self.now()+5000;
    var confirmed=false, observed=rootApp(before), visibleSince=observed?self.now():null;
    while(!confirmed&&self.now()<until){
        if(observed&&!self.available(match)){
            self.diagnostic.targetUnavailable=true;
            break;
        }
        try{
            check(owns(await self.get(match,'uuid')),'RHMI_TARGET_CHANGED');
            var stack=await self.get(match,'applicationStack');
            self.diagnostic.stackAfter=stackInfo(stack);
            if(rootApp(stack)){
                markForeground();
                observed=true;
                if(visibleSince===null)visibleSince=self.now();
                confirmed=self.now()-visibleSince>=FOREGROUND_CONFIRM_MS;
            }else visibleSince=null;
        }catch(error){
            if(!temporaryTransportError(error))throw error;
            visibleSince=null;
            self.diagnostic.confirmationRetries=(self.diagnostic.confirmationRetries||0)+1;
        }
        if(!confirmed && self.now()<until)await self.delay(150);
    }
    self.diagnostic.foregroundObserved=observed;
    var confirmationError=confirmed?null:self.diagnostic.targetUnavailable?'APP_CLOSED_DURING_LAUNCH':
        observed?'APP_LEFT_FOREGROUND':'OPEN_UNCONFIRMED';
    self.emit(confirmed?'hmi_stack_confirmed':'hmi_stack_unconfirmed');
    return {appId:target.appId,appStart:accepted.StartAppErrors,entryOpen:uncertainOpenReply?'REPLY_UNKNOWN':openResult?openResult.RemoteError:'NOT_NEEDED',
        hmiStackConfirmed:confirmed,confirmationError:confirmationError,visualUserConfirmation:false,instancesScanned:states.length,instance:match.name,
        openMethod:self.config.openMethod,mappedStateId:stateId,elapsedMs:Math.round(self.now()-began)};
};
NativeLauncher.prototype.close=async function(){
    var self=this;
    for(var i=0;i<self.proxies.length;i++){
        var p=self.proxies[i];if(typeof p.shutdown==='function'){
            try{await self.tick(function(){return p.shutdown();});}catch(e){}
        }
    }
    self.proxies=[];
};
module.exports={NativeLauncher:NativeLauncher,profile:profile,rootApp:rootApp};
