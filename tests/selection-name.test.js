'use strict';
// Simulate the firmware's explicit contract: SelectionName must resolve to
// an Asset, not an inline Text. The BMW SDK itself is never executed here.
var assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),api=require('../dist/dorin_mguhome/source/javascript/widget');
async function main(){
    var spec=JSON.parse(JSON.stringify(require('../apps/dorin_mguhome/app.json')));spec.startWidget.pool=spec.startWidget.pool.slice(0,1);
    var strings={},handles={},next=100,models=[],warn=[],flushes=0,rejectFlush=true,taps=[];
    var initial=require('../dist/dorin_mguhome/source/rhmiDataStartWidget/variantGroups/Common/texts/ro_RO.json');
    Object.keys(initial).forEach(function(k){strings[k]=initial[k];handles[k]=next++;});
    var bundle={setStrings:async function(values){Object.keys(values).forEach(function(k){if(!handles[k])throw Error('E_RHMI_UNKNOWN_SID');strings[k]=values[k];});}};
    function accept(value,type){if(type!=='StringId'||!handles[value])throw Error('Expected SelectionName in Asset format!');return handles[value];}
    assert.throws(function(){accept('Warm-Up','Text');},/Expected SelectionName in Asset format/);
    var comp={getStringBundle:function(){return bundle;},setProperty:async function(){},setValue:async function(cell,value,type){if(cell==='SelectionName')models.push(accept(value,type));}};
    var widget={comp:comp,onChange:function(){},onTap:function(fn){taps.push(fn);},instances:function(){return[];}};
    var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mgu-home-name-')),row={componentId:1000,appId:'warmup',entryName:'MAIN',title:'Warm-Up',label:'Warm-Up',version:'1',available:true};
    try{
        var ctx={spec:spec,dataDir:dir,widget:widget,widgetSupportAvailable:true,createWidget:function(){throw Error('Unexpected slot');},log:{warn:function(s){warn.push(s);}},
            app:{getCurrentVehicleUnits:async function(){return{getLanguage:function(){return'ro_RO';}};},startWidgetRhmiApplication:{flush:async function(){flushes++;if(rejectFlush)throw Error('RETRY_FLUSH');}}}};
        var client={request:async function(op){if(op==='providers')return{schema:1,records:[row],nativeCount:3};if(op==='icon')return null;throw Error(op);}};
        var m=api.create(ctx,client,{resources:dir});await m.refresh(true);await m.tick();
        assert.strictEqual(m.snapshot().submittedCount,0);assert.strictEqual(m.snapshot().publicationError,'RETRY_FLUSH');
        rejectFlush=false;await m.tick();assert.strictEqual(m.snapshot().submittedCount,1);assert.strictEqual(m.snapshot().publicationError,null);assert.ok(flushes>=2);
        var handle=models[models.length-1];row=Object.assign({},row,{label:'Încălzire motor',title:'Încălzire motor',version:'2'});
        await m.refresh(true);assert.strictEqual(m.snapshot().submittedCount,0);await m.tick();
        assert.strictEqual(strings.SID_MH_PROVIDER_1000,'Încălzire motor');assert.strictEqual(models[models.length-1],handle,'Rename changes string content without replacing the mandatory selection handle');
        assert.strictEqual(m.snapshot().submittedCount,1);assert.strictEqual(warn.filter(function(s){return /Asset format/.test(s);}).length,0);
        console.log('PASS: rejects old inline SelectionName, publishes resource-backed names, preserves handles on Unicode rename and retries failed flush without claiming success');
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
