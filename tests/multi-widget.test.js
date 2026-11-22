'use strict';
var assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os'),api=require('../dist/dorin_mguhome/source/javascript/widget');
async function main(){
    var appSpec=require('../apps/dorin_mguhome/app.json'),widgets=[],launches=[],calls=[],fail=false,nativeCount=1,launchError=null;
    var rows=[{componentId:1000,appId:'warmup',entryName:'MAIN',title:'Warmup',label:'Warmup',version:'1',available:true},
        {componentId:1001,appId:'gforce',entryName:'MAIN',title:'G Force',label:'G Force',version:'1',available:true}];
    var strings={};var bundle={setStrings:async function(values){Object.assign(strings,values);}};
    function widget(){var values=[],properties={},taps=[],changes=[],images=[],instances=[{spawnId:7,big:true,visible:true}];
        var w={values:values,properties:properties,images:images,instances:function(){return instances;},
            onTap:function(fn){taps.push(fn);},onChange:function(fn){changes.push(fn);},
            emitChange:function(reason){changes.forEach(function(fn){fn(reason);});},
            set:async function(id,cell,value,type){values.push({id:id,cell:cell,value:value,type:type});},
            image:async function(id,canvas){images.push({id:id,canvas:canvas});},tap:async function(){for(var fn of taps)await fn({spawnId:7});},
            comp:{getStringBundle:function(){return bundle;},setProperty:async function(k,v){if(k==='Enabled')throw Error('Native StartWidget rejects Enabled');properties[k]=v;},setValue:async function(k,v,type){if(k==='SelectionName'&&type!=='StringId')throw Error('Expected SelectionName in Asset format');properties[k]=v;}}};widgets.push(w);return w;}
    var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mgu-home-widget-'));
    try{
        var ctx={spec:appSpec,dataDir:dir,widget:widget(),createWidget:widget,
            app:{currentVehicleUnits:{getLanguage:function(){return'ro_RO';}},startWidgetRhmiApplication:{flush:async function(){}}},log:{warn:function(){}}};
        var client={request:async function(op,args){calls.push(op);if(fail)throw Error('OFFLINE');
            if(op==='providers'){assert.strictEqual(args.language,'ro_RO');return{schema:1,records:rows,nativeCount:nativeCount};}
            if(op==='icon')return null;
            if(op==='launchProvider'){
                var row=rows.find(function(r){return r.componentId===args.componentId;});
                if(!row||!row.available)throw Error('APP_MISSING');
                launches.push({appId:row.appId,entryName:row.entryName});return{lastError:launchError};
            }throw Error('Unexpected '+op);}};
        var manager=api.create(ctx,client,{resources:dir});await manager.refresh(true);await manager.tick();
        assert.strictEqual(widgets.length,64);assert.strictEqual(strings[widgets[0].properties.SelectionName],'Warmup');assert.strictEqual(strings[widgets[1].properties.SelectionName],'G Force');assert.strictEqual(widgets[63].properties.Visible,undefined);
        assert.strictEqual(widgets[0].properties.Widget,'LT_Table_OnlineApps_DriveRecorderWidget');
        assert.strictEqual(widgets[0].properties.SelectionIcon,'mgu_home_provider1000.png');
        assert.strictEqual(widgets[63].properties.SelectionName,undefined);assert.strictEqual(widgets[63].properties.Widget,undefined);assert.strictEqual(widgets[63].properties.SelectionIcon,undefined);
        assert.ok(widgets[0].values.some(function(v){return v.cell==='Title'&&v.value==='Warmup';}));
        assert.ok(widgets[1].values.some(function(v){return v.cell==='Title'&&v.value==='G Force';}));
        assert.strictEqual(calls.filter(function(op){return op==='icon';}).length,2);
        var beforeWrites=widgets[0].values.length,beforeImages=widgets[0].images.length;
        ['shown','hidden','placed','resized','shown'].forEach(function(reason){widgets[0].emitChange(reason);});
        await manager.tick();
        assert.strictEqual(widgets[0].values.length,beforeWrites);
        assert.strictEqual(widgets[0].images.length,beforeImages);
        var reads=calls.filter(function(op){return op==='providers';}).length;
        await widgets[0].tap();await widgets[1].tap();
        assert.strictEqual(calls.filter(function(op){return op==='providers';}).length,reads);
        assert.deepStrictEqual(launches,[{appId:'warmup',entryName:'MAIN'},{appId:'gforce',entryName:'MAIN'}]);
        // Same spawn ID in both components must stay independent after a target update.
        rows=rows.map(function(r){return Object.assign({},r,r.appId==='warmup'?{entryName:'NEW_ENTRY',version:'2',title:'Warmup 2',label:'Warmup 2'}:{});});
        await widgets[0].tap();assert.strictEqual(launches[2].entryName,'NEW_ENTRY');assert.strictEqual(launches[2].appId,'warmup');
        rows=rows.map(function(r){return Object.assign({},r,r.appId==='warmup'?{available:false}:{});});
        await widgets[0].tap();await widgets[63].tap();assert.strictEqual(launches.length,3);
        await manager.tick();assert.strictEqual(widgets[0].properties.Visible,1);assert.strictEqual(widgets[0].properties.Enabled,undefined);
        var before=widgets[1].properties.SelectionName;fail=true;await manager.refresh(true);await manager.tick();
        assert.strictEqual(widgets[1].properties.SelectionName,before);assert.strictEqual(widgets[1].properties.Visible,1);assert.ok(manager.snapshot().error);
        assert.ok(widgets[0].images.length>0&&widgets[1].images.length>0);
        assert.strictEqual(widgets[0].values.filter(function(v){return v.cell==='Title'&&v.value==='MGU widget app';}).length,0);
        fail=false;
        rows.push({componentId:1002,appId:'future',entryName:'@single',title:'Future app',detail:'Live summary',version:'1',available:true});
        var now=Date.now;Date.now=function(){return now()+11000;};
        try{await manager.tick();}finally{Date.now=now;}
        assert.strictEqual(strings.SID_MH_PROVIDER_1002,'Future app');
        assert.ok(widgets[2].values.some(function(v){return v.cell==='TextRecordings'&&v.value==='Live summary';}));
        await widgets[2].tap();
        assert.deepStrictEqual(launches[3],{appId:'future',entryName:'@single'});
        launchError='APP_CLOSED_DURING_LAUNCH';
        await widgets[2].tap();await manager.tick();
        assert.ok(widgets[2].values.some(function(v){return v.cell==='TimeElapsed'&&v.value==='SID_MH_OPEN_FROM_APPS';}));
        console.log('PASS: 64 separate components, equal spawn IDs route independently, target entry refresh, missing targets fail closed and transient backend failure preserves picker definitions');
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
