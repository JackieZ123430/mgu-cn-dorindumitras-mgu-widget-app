'use strict';
var assert=require('assert'),api=require('../src/native-launch');
var appUuid='11111111-1111-4111-8111-111111111111',entryUuid='22222222-2222-4222-8222-222222222222';
var target={appId:'demo_app',applicationUuid:appUuid,entryUuid:entryUuid};
function configs(){
    var input=function(e){return{t:'Struct',e:e};};
    return{app:{name:'AppStart',serviceId:63946,version:{major:0,minor:1},instances:{MainAppInst1:128},methods:{
        startApp:{id:1,schema:input([{n:'appId',t:'Utf8D'},{n:'parameters',t:'ArrayD',e:{t:'Utf8D'}}]),retSchema:input([{n:'StartAppErrors',t:'Enum',e:{OK:0}}])},
        forbidden:{id:99}}},rhmi:{name:'RemoteHmiApplication',serviceId:64680,version:{major:1,minor:0},
        instances:{RemoteHmiApplicationInst1:128,RemoteHmiApplicationInst2:129,RemoteHmiApplicationInst3:130},
        methods:{openEntryState:{id:9,schema:input([{n:'entryUuid',t:'Utf8D'}]),retSchema:input([{n:'RemoteError',t:'Enum',e:{STATUS_OK:0}}])},
            openState:{id:10,schema:input([{n:'remoteStateId',t:'UInt32'}]),retSchema:input([{n:'RemoteError',t:'Enum',e:{STATUS_OK:0}}])}},
        fields:{uuid:{getter:{id:1}},entryPoints:{getter:{id:2}},applicationStack:{getter:{id:3}}},eventGroups:{}}};
}
function environment(change){
    change=change||{};var c=configs(),calls=[],closed=0,now=0,front=!!change.alreadyFront,uuidReads=0,mapReads=0;
    var preparationTimeouts=change.preparationTimeouts||0,confirmationTimeouts=change.confirmationTimeouts||0,openedAt=null;
    var prepared=new Set(),initializing=0,peakInitializing=0;
    if(change.moreInstances){
        for(var i=4;i<=24;i++)c.rhmi.instances['RemoteHmiApplicationInst'+i]=127+i;
    }
    var native={buildProxy:async function(cfg,name){
        assert.ok(!cfg.methods.forbidden,'Unused native operations are removed');
        var main=name==='MainAppInst1',selected=name==='RemoteHmiApplicationInst2';
        return{init:async function(){
                if(change.failInit && name==='RemoteHmiApplicationInst3')throw Error('init');
                if(!main){
                    if(change.moreInstances){
                        peakInitializing=Math.max(peakInitializing,++initializing);
                        await new Promise(function(resolve){setImmediate(resolve);});
                        initializing--;
                    }
                    prepared.add(name);
                }
            },
            isAvailable:function(){
                if(main)return !change.unavailable;
                if(selected&&change.departAfterOpen&&openedAt!==null&&now-openedAt>=change.departAfterOpen)return false;
                return !!(selected || ((change.duplicate||change.staleHint)&&name==='RemoteHmiApplicationInst3'));
            },
            subscribeToAvailability:function(fn){fn(this.isAvailable());},
            getValue:async function(field){
                if(field==='uuid'){
                    if(change.staleHint&&!selected)return '33333333-3333-4333-8333-333333333333';
                    if(change.reuse && selected && ++uuidReads>=2)return '33333333-3333-4333-8333-333333333333';
                    return appUuid;
                }
                if(field==='entryPoints')return change.unmapped||++mapReads<=(change.lateMap||0)?{}:new Map([[entryUuid,change.stateId===undefined?1000:change.stateId]]);
                if(field==='applicationStack'){
                    if(change.loseForegroundAfterOpen&&openedAt!==null&&now-openedAt>=change.loseForegroundAfterOpen)front=false;
                    var remaining=front?confirmationTimeouts:preparationTimeouts;
                    if(remaining>0){
                        if(front)confirmationTimeouts--;
                        else preparationTimeouts--;
                        throw Error('method call get:applicationStack() with session 681(0x2a9) timed out after 600ms');
                    }
                    return front?new Map([['ROOT_APP',[1000]]]):{};
                }
                throw Error('Unexpected read '+field);
            },callMethod:async function(method,args,timeout){
                calls.push({method:method,args:args,instance:name});assert.ok(timeout>0);
                if(main){
                    assert.strictEqual(method,'startApp');
                    assert.deepStrictEqual(args,{appId:'demo_app',parameters:[]});
                    if(change.requirePrepared)assert.strictEqual(prepared.size,Object.keys(c.rhmi.instances).length,
                        'Cold launch must listen before asking MainApp to start');
                    return{StartAppErrors:change.startError||'OK'};
                }
                assert.ok(selected,'Must not open a different application');
                if(change.openMode==='mapped_state'){
                    assert.strictEqual(method,'openState');assert.deepStrictEqual(args,{remoteStateId:change.stateId===undefined?1000:change.stateId});
                    assert.ok(!cfg.methods.openEntryState,'Only the selected native operation is exposed');
                }else{assert.strictEqual(method,'openEntryState');assert.deepStrictEqual(args,{entryUuid:entryUuid});}
                if(!change.noFront){front=true;openedAt=now;}
                if(change.openTimeout)throw Error('method call openState timed out');
                return{RemoteError:change.openError||'STATUS_OK'};
            },shutdown:async function(){closed++;}};
    }};
    var launcher=new api.NativeLauncher({native:native,appConfig:c.app,rhmiConfig:c.rhmi,openMode:change.openMode,instanceHint:change.instanceHint,now:function(){return now;},delay:async function(ms){now+=ms;}});
    return{launcher:launcher,calls:calls,closed:function(){return closed;},peakInitializing:function(){return peakInitializing;}};
}
async function failure(options,expected,count){
    var e=environment(options);await assert.rejects(e.launcher.activate(target),expected);
    assert.strictEqual(e.calls.length,count);await e.launcher.close();
}
async function main(){
    var c=configs();c.app.methods.startApp.id=4;assert.throws(function(){api.profile(c.app,c.rhmi);},/PROFILE_MISMATCH/);
    var e=environment({requirePrepared:true}),result=await e.launcher.activate(target);
    assert.strictEqual(result.hmiStackConfirmed,true);assert.strictEqual(result.visualUserConfirmation,false);
    assert.ok(result.elapsedMs>=800);
    assert.strictEqual(result.confirmationError,null);
    assert.deepStrictEqual(e.calls.map(function(x){return x.method;}),['startApp','openEntryState']);
    await e.launcher.close();assert.strictEqual(e.closed(),4);
    e=environment({moreInstances:true,requirePrepared:true});
    result=await e.launcher.activate(target);
    assert.strictEqual(result.instancesScanned,24);
    assert.strictEqual(e.peakInitializing(),8);
    assert.ok(e.launcher.diagnostic.firstForegroundMs>=e.launcher.diagnostic.discoveryReadyMs);
    await e.launcher.close();assert.strictEqual(e.closed(),25);
    e=environment({alreadyFront:true,unmapped:true});result=await e.launcher.activate(target);assert.strictEqual(result.entryOpen,'NOT_NEEDED');assert.strictEqual(e.calls.length,1);await e.launcher.close();
    e=environment({noFront:true});result=await e.launcher.activate(target);assert.strictEqual(result.hmiStackConfirmed,false);await e.launcher.close();
    for(var interruption of [{departAfterOpen:150},{loseForegroundAfterOpen:150}]){
        e=environment(interruption);
        result=await e.launcher.activate(target);
        assert.strictEqual(result.hmiStackConfirmed,false);
        assert.strictEqual(e.launcher.diagnostic.foregroundObserved,true);
        assert.strictEqual(result.confirmationError,interruption.departAfterOpen?'APP_CLOSED_DURING_LAUNCH':'APP_LEFT_FOREGROUND');
        assert.strictEqual(e.calls.length,2,'An interrupted launch must not be retried');
        await e.launcher.close();
    }
    await failure({startError:'APP_NOT_STARTABLE'},/APPSTART_APP_NOT_STARTABLE/,1);
    await failure({unavailable:true},/APPSTART_UNAVAILABLE/,0);
    await failure({failInit:true},/DISCOVERY_INCOMPLETE/,0);
    await failure({duplicate:true},/UUID_AMBIGUOUS/,1);
    await failure({unmapped:true},/ENTRY_NOT_MAPPED/,1);
    await failure({reuse:true},/TARGET_CHANGED/,1);
    await failure({openError:'INVALID_UUID'},/ENTRY_OPEN_INVALID_UUID/,2);
    e=environment({openMode:'mapped_state',stateId:6230});result=await e.launcher.activate(target);
    assert.strictEqual(result.hmiStackConfirmed,true);assert.strictEqual(result.openMethod,'openState');assert.strictEqual(result.mappedStateId,6230);
    assert.deepStrictEqual(e.calls[1].args,{remoteStateId:6230});
    assert.strictEqual(e.launcher.diagnostic.mappedStateId,6230);assert.deepStrictEqual(e.launcher.diagnostic.stackBefore,{});
    assert.deepStrictEqual(e.launcher.diagnostic.stackAfter,{ROOT_APP:[1000]});await e.launcher.close();
    e=environment({openMode:'mapped_state',lateMap:3,instanceHint:'RemoteHmiApplicationInst2'});result=await e.launcher.activate(target);
    assert.strictEqual(result.hmiStackConfirmed,true);assert.strictEqual(result.instancesScanned,1);
    assert.strictEqual(result.mappedStateId,1000);await e.launcher.close();
    e=environment({openMode:'mapped_state',instanceHint:'RemoteHmiApplicationInst3',staleHint:true});result=await e.launcher.activate(target);
    assert.strictEqual(result.instance,'RemoteHmiApplicationInst2');assert.strictEqual(result.instancesScanned,3);await e.launcher.close();
    e=environment({openMode:'mapped_state',preparationTimeouts:1,confirmationTimeouts:2});
    result=await e.launcher.activate(target);
    assert.strictEqual(result.hmiStackConfirmed,true);
    assert.strictEqual(e.launcher.diagnostic.prepareReadRetries,1);
    assert.strictEqual(e.launcher.diagnostic.confirmationRetries,2);
    assert.deepStrictEqual(e.calls.map(function(call){return call.method;}),['startApp','openState']);
    await e.launcher.close();
    e=environment({openMode:'mapped_state',openTimeout:true,confirmationTimeouts:1});
    result=await e.launcher.activate(target);
    assert.strictEqual(result.entryOpen,'REPLY_UNKNOWN');
    assert.strictEqual(result.hmiStackConfirmed,true);
    assert.strictEqual(e.calls.length,2);
    await e.launcher.close();
    e=environment({openMode:'mapped_state',confirmationTimeouts:100});
    result=await e.launcher.activate(target);
    assert.strictEqual(result.hmiStackConfirmed,false);
    assert.strictEqual(e.calls.length,2);
    await e.launcher.close();
    await failure({openMode:'mapped_state',stateId:0},/INVALID_MAPPED_STATE/,1);
    await failure({openMode:'mapped_state',stateId:'1000'},/INVALID_MAPPED_STATE/,1);
    await failure({openMode:'mapped_state',reuse:true},/TARGET_CHANGED/,1);
    await failure({openMode:'mapped_state',openError:'INVALID_UUID'},/STATE_OPEN_INVALID_UUID/,2);
    console.log('PASS: minimal native profile, normal AppStart path, exact UUID/entry routing, foreground readback, duplicates, reuse, errors and cleanup');
}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
