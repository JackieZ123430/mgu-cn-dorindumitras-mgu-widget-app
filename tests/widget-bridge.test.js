'use strict';
// Only this project's bridge and simulated SDK callbacks execute on the host.
var assert=require('assert'),EventEmitter=require('events'),bridge=require('../kit/runtime/widget-bridge');
function component(){var c=new EventEmitter();c.spawnedInstances={};c.received=[];c.configure=function(snapshot){c.spawnedInstances=Object.assign({},snapshot);};
    c.parseUserEvent=function(ev){c.received.push(ev);c.emit(ev.type,ev.data);};return c;}
async function scenario(method){
    var app=new EventEmitter(),a=component(),b=component(),calls=0,initialEvents,ta=0,tb=0,placedA=0,resized=0,hidden=0;
    var directCalls=0;
    var rhmi={getById:function(id){return id===1000?a:id===1001?b:null;},parseUserEvent:function(ev){directCalls++;var c=this.getById(ev.sourceId);if(c)c.parseUserEvent(ev);}};
    app[method]=async function(raw){calls++;var cfg=JSON.parse(raw.configData);initialEvents=cfg.events;app.startWidgetRhmiApplication=rhmi;
        Object.keys(cfg.components).forEach(function(id){rhmi.getById(Number(id)).configure(cfg.components[id]);});app.emit('startWidgetInitialized',rhmi);
        // Model the original SDK's own replay: a bridge that also replays this
        // list would produce two cold-start launches.
        cfg.events.forEach(function(ev){var c=rhmi.getById(ev.componentId);if(c)c.emit(ev.type,ev);});return{};};
    app.on('startWidgetInitialized',function(){a.on('action',function(){ta++;});b.on('action',function(){tb++;});a.on('created',function(){placedA++;});a.on('resize',function(){resized++;});a.on('visible',function(){hidden++;});});
    assert.strictEqual(bridge.install(app),true);assert.strictEqual(bridge.install(app),true);
    // AppStatus binds the callback during SDK start; install must occur first.
    var rpc=app[method].bind(app);
    await rpc({configData:JSON.stringify({command:'CREATE_START_WIDGET_RHMI_APP',components:{1000:{7:{widgetSize:1}},1001:{7:{widgetSize:2}}},events:[
        {type:'created',componentId:1000,spawnId:7,context:'A',widgetSize:1},{type:'action',componentId:1001,spawnId:7},
        {type:'resize',componentId:1000,spawnId:7,widgetSize:2},{type:'visible',componentId:1000,spawnId:7,visible:false}]})});
    assert.deepStrictEqual(initialEvents,[]);assert.strictEqual(calls,1);assert.strictEqual(ta,0);assert.strictEqual(tb,1);assert.strictEqual(placedA,1);assert.strictEqual(resized,1);assert.strictEqual(hidden,1);
    assert.strictEqual(a.spawnedInstances[7].context,'A');assert.strictEqual(a.spawnedInstances[7].widgetSize,2);
    var action={eventType:'ACTION',sourceId:1000,type:'action',data:{spawnId:7}};
    rhmi.parseUserEvent(action);assert.strictEqual(ta,0,'The delegated direct stream must not duplicate forwarded widget taps');
    await rpc({configData:JSON.stringify({command:'SEND_EVENTS',rhmiEvents:{1000:[action]}})});
    assert.strictEqual(calls,1,'SEND_EVENTS must not reinitialize the SDK');assert.strictEqual(ta,1);assert.strictEqual(tb,1);assert.deepStrictEqual(a.received,[action]);
    rhmi.parseUserEvent({eventType:'RESTORE_HMI',sourceId:1000});assert.strictEqual(directCalls,1,'Application notifications must retain their original SDK path');
    // Newer forwarding-aware SDKs use the forwarded event parser when enabled.
    b._rhmiEventsForwarding=true;b.parseForwardedRhmiUserEvent=function(ev){b.emit(ev.type,ev.data);};
    await rpc({configData:JSON.stringify({command:'SEND_EVENTS',rhmiEvents:{1001:[action],9999:[action]}})});assert.strictEqual(tb,2);assert.strictEqual(ta,1);
    assert.deepStrictEqual(await rpc({configData:'invalid'}),{});
    assert.deepStrictEqual(await rpc({configData:JSON.stringify({command:'UNKNOWN'})}),{});assert.strictEqual(calls,1);
}
(async function(){await scenario('createStartWidgetRhmiApplication');await scenario('_createStartWidgetRhmiApplication');
    assert.strictEqual(bridge.install({}),false);console.log('PASS: public and legacy SDK callback names, binding before SDK start, one cold action, complete initial events, scoped subsequent events and forwarding-aware parser');
})().catch(function(e){console.error(e.stack);process.exitCode=1;});
