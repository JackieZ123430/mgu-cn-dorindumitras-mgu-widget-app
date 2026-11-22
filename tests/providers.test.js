'use strict';
var assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os'),api=require('../native/mgu-home/providers');
var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mgu-home-providers-')),root=path.join(dir,'oap'),own=path.join(root,'oap_12266'),stateDir=path.join(dir,'state');
function app(id,native){return{appId:id,title:id,version:'1.0',localOnly:true,nativeWidget:!!native,entries:[{name:'MAIN'}]};}
try{
    var apps=[app('warmup'),app('gforce'),app('ambient',true),Object.assign(app('factory'),{localOnly:false})];
    var s=api.sync({schema:1,records:[]},apps);assert.strictEqual(s.records.length,2);assert.strictEqual(s.nativeCount,1);
    var warm=s.records.find(function(r){return r.appId==='warmup';}),g=s.records.find(function(r){return r.appId==='gforce';});
    s=api.sync(s,[app('gforce'),app('new_app')]);
    assert.strictEqual(s.records.find(function(r){return r.appId==='warmup';}).available,false);
    assert.notStrictEqual(s.records.find(function(r){return r.appId==='new_app';}).componentId,warm.componentId);
    s=api.sync(s,[app('warmup',true),app('gforce')]);
    assert.strictEqual(s.records.find(function(r){return r.appId==='warmup';}).componentId,warm.componentId);
    assert.ok(s.records.find(function(r){return r.appId==='warmup';}).label.indexOf('(MGU widget app)')>0);
    assert.throws(function(){api.validate({schema:1,records:[warm,warm]});},/AMBIGUOUS/);
    var many=Array.from({length:64},function(_,i){return app('app'+i);});var full=api.sync({schema:1,records:[]},many);
    var filled=api.sync(full,many.concat([app('extra')]));
    assert.strictEqual(filled.poolFull,true);assert.strictEqual(filled.records.length,64);
    fs.mkdirSync(path.join(own,'source'),{recursive:true});fs.writeFileSync(path.join(own,'source/package.json'),JSON.stringify({name:'dorin_mguhome'}));
    fs.cpSync(path.resolve(__dirname,'../dist/dorin_mguhome/rhmiDataStartWidget'),path.join(own,'rhmiDataStartWidget'),{recursive:true});
    // An update must also remove the unsupported property from existing
    // 0.2.2 metadata, not only omit it when building a fresh package.
    var oldJson=path.join(own,'rhmiDataStartWidget/uiDescription/uiDescription.json'),oldXml=path.join(own,'rhmiDataStartWidget/uiDescription/application.xml');
    var legacy=JSON.parse(fs.readFileSync(oldJson));Object.keys(legacy.containers['500'].components).forEach(function(id){var c=legacy.containers['500'].components[id];c.properties.Enabled={value:0,type:'UInt'};c.cells={Widget:{value:'LT_Table_OnlineApps_DriveRecorderWidget',type:'Text'},SelectionName:{value:'SID_MH_PROVIDER_'+id,type:'StringId'},SelectionIcon:{value:'mgu_home_provider'+id+'.png',type:'ResourceId'}};});
    fs.writeFileSync(oldJson,JSON.stringify(legacy));fs.writeFileSync(oldXml,fs.readFileSync(oldXml,'utf8').replace(/(<component[^>]*>)/g,'$1\n<property id="1" value="0"/>'));
    var sentinel=path.join(root,'target-package.txt');fs.writeFileSync(sentinel,'Target app must remain unchanged');
    var manager=new api.Manager({root:root,directory:stateDir,read:function(){return{apps:apps,unsupported:[]};},uid:function(){return 12266;},icon:function(){return null;}});
    var r=manager.refresh('ro_RO');assert.strictEqual(r.metadataError,null);assert.strictEqual(r.records.length,2);
    var xml=path.join(own,'rhmiDataStartWidget/uiDescription/application.xml'),json=path.join(own,'rhmiDataStartWidget/uiDescription/uiDescription.json');
    var xml1=fs.readFileSync(xml,'utf8'),json1=fs.readFileSync(json,'utf8');manager.refresh();
    assert.strictEqual(fs.readFileSync(xml,'utf8'),xml1);assert.strictEqual(fs.readFileSync(json,'utf8'),json1);
    var components=JSON.parse(json1).containers['500'].components;
    assert.ok(Object.keys(components).every(function(id){return components[id].properties.Enabled===undefined;}));
    assert.ok(!/<property\s+id="1"/.test(xml1));
    assert.strictEqual(components[warm.componentId].properties.Visible.value,1);
    assert.strictEqual(components[warm.componentId].cells.SelectionName.type,'StringId');
    var sid=components[warm.componentId].cells.SelectionName.value;
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(own,'rhmiDataStartWidget/strings/ro_RO.json')))[sid],'warmup');
    assert.strictEqual(components['1063'].properties.Visible.value,0);
    assert.deepStrictEqual(components['1063'].cells,{},'Remove phantom picker cells left by 0.2.3');
    assert.strictEqual(fs.statSync(path.join(stateDir,'providers.json')).mode&0o777,0o600);
    apps=[app('gforce')];r=manager.refresh(undefined,true);
    assert.strictEqual(r.records.find(function(x){return x.appId==='gforce';}).componentId,g.componentId);
    components=JSON.parse(fs.readFileSync(json)).containers['500'].components;
    assert.strictEqual(components[warm.componentId].properties.Visible.value,1);assert.strictEqual(components[warm.componentId].properties.Enabled,undefined);
    var restarted=new api.Manager({root:root,directory:stateDir,read:function(){return{apps:[app('gforce'),app('later')],unsupported:[]};},uid:function(){return 12266;},icon:function(){return null;}});
    var discovered=restarted.refresh();
    assert.strictEqual(discovered.records.find(function(x){return x.appId==='gforce';}).componentId,g.componentId);
    var added=discovered.records.find(function(x){return x.appId==='later';});
    assert.strictEqual(added.available,true);
    assert.strictEqual(JSON.parse(fs.readFileSync(json)).containers['500'].components[added.componentId].cells.SelectionName.value,'SID_MH_PROVIDER_'+added.componentId);
    assert.strictEqual(fs.readFileSync(sentinel,'utf8'),'Target app must remain unchanged');
    fs.writeFileSync(path.join(stateDir,'providers.json'),'corrupt');
    assert.throws(function(){new api.Manager({root:root,directory:stateDir});});
    console.log('PASS: independent stable provider IDs, native widget deduplication, removal/update/restart, durable own metadata, unused slots hidden and no target writes');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
